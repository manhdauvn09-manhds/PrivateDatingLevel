import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../services/auth_service.dart';
import '../core/constants.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:dio/dio.dart';

enum AuthStatus { unknown, authenticated, unauthenticated }

class AuthState {
  final AuthStatus status;
  final String? userId;
  final String? userStatus; // new/verified/pending/deactivated
  final String? errorMessage;

  const AuthState({
    required this.status,
    this.userId,
    this.userStatus,
    this.errorMessage,
  });

  AuthState copyWith({
    AuthStatus? status,
    String? userId,
    String? userStatus,
    String? errorMessage,
  }) =>
      AuthState(
        status: status ?? this.status,
        userId: userId ?? this.userId,
        userStatus: userStatus ?? this.userStatus,
        errorMessage: errorMessage ?? this.errorMessage,
      );
}

class AuthNotifier extends StateNotifier<AuthState> {
  final AuthService _authService;
  final FlutterSecureStorage _storage;
  final Dio _dio;

  AuthNotifier(this._authService, this._storage, this._dio)
      : super(const AuthState(status: AuthStatus.unknown)) {
    _checkAuthStatus();
  }

  Future<void> _checkAuthStatus() async {
    try {
      final token = await _storage.read(key: AppConstants.accessTokenKey);
      if (token == null || token.isEmpty) {
        state = const AuthState(status: AuthStatus.unauthenticated);
        return;
      }
      // Validate token with server
      final userId = await _storage.read(key: AppConstants.userIdKey);
      final userStatus = await _storage.read(key: AppConstants.userStatusKey);
      state = AuthState(
        status: AuthStatus.authenticated,
        userId: userId,
        userStatus: userStatus,
      );
    } catch (_) {
      state = const AuthState(status: AuthStatus.unauthenticated);
    }
  }

  Future<void> initiateSignIn() async {
    await _authService.initiateOIDCFlow();
  }

  Future<String?> handleCallback(String authCode) async {
    try {
      final response = await _authService.handleAuthCallback(authCode);
      await _storage.write(key: AppConstants.accessTokenKey, value: response.accessToken);
      await _storage.write(key: AppConstants.refreshTokenKey, value: response.refreshToken);
      await _storage.write(key: AppConstants.userIdKey, value: response.userId);
      await _storage.write(key: AppConstants.userStatusKey, value: response.userStatus);

      state = AuthState(
        status: AuthStatus.authenticated,
        userId: response.userId,
        userStatus: response.userStatus,
      );
      return response.nextScreen; // '/home', '/profile/step1', etc.
    } catch (e) {
      state = AuthState(
        status: AuthStatus.unauthenticated,
        errorMessage: e.toString(),
      );
      return null;
    }
  }

  Future<void> signOut() async {
    await _storage.deleteAll();
    state = const AuthState(status: AuthStatus.unauthenticated);
  }

  Future<bool> refreshToken() async {
    try {
      final refreshToken = await _storage.read(key: AppConstants.refreshTokenKey);
      if (refreshToken == null) return false;

      final response = await _dio.post(
        '${AppConstants.baseUrl}/api/v1/auth/refresh',
        data: {'refresh_token': refreshToken},
      );
      final data = response.data;
      await _storage.write(key: AppConstants.accessTokenKey, value: data['access_token']);
      await _storage.write(key: AppConstants.refreshTokenKey, value: data['refresh_token']);
      return true;
    } catch (_) {
      await signOut();
      return false;
    }
  }
}

// Providers
final _storageProvider = Provider((ref) => const FlutterSecureStorage(
      aOptions: AndroidOptions(encryptedSharedPreferences: true),
    ));

final _dioProvider = Provider((ref) => Dio(BaseOptions(baseUrl: AppConstants.baseUrl)));

final _authServiceProvider = Provider((ref) => AuthService(
      storage: ref.read(_storageProvider),
    ));

final authProvider = StateNotifierProvider<AuthNotifier, AuthState>((ref) {
  return AuthNotifier(
    ref.read(_authServiceProvider),
    ref.read(_storageProvider),
    ref.read(_dioProvider),
  );
});
