import 'dart:convert';
import 'dart:math';
import 'package:crypto/crypto.dart';
import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:url_launcher/url_launcher.dart';
import '../core/constants.dart';
import '../core/dio_client.dart';

class AuthTokens {
  final String accessToken;
  final String refreshToken;
  final String userId;
  final String userStatus;

  const AuthTokens({
    required this.accessToken,
    required this.refreshToken,
    required this.userId,
    required this.userStatus,
  });

  factory AuthTokens.fromJson(Map<String, dynamic> json) {
    return AuthTokens(
      accessToken: json['access_token'] as String,
      refreshToken: json['refresh_token'] as String,
      userId: json['user_id'] as String,
      userStatus: (json['user_status'] as String?) ?? 'active',
    );
  }
}

class AuthService {
  static const FlutterSecureStorage _storage = FlutterSecureStorage();

  // ---------------------------------------------------------------------------
  // PKCE helpers
  // ---------------------------------------------------------------------------

  /// Generate a cryptographically random code verifier (base64url-encoded).
  String generatePKCEVerifier() {
    final random = Random.secure();
    final bytes = List<int>.generate(32, (_) => random.nextInt(256));
    return base64UrlEncode(bytes).replaceAll('=', '');
  }

  /// Derive the PKCE code challenge from the verifier (S256 method).
  String generateCodeChallenge(String verifier) {
    final bytes = utf8.encode(verifier);
    final digest = sha256.convert(bytes);
    return base64UrlEncode(digest.bytes).replaceAll('=', '');
  }

  /// Generate a random state parameter for CSRF protection.
  String _generateState() {
    final random = Random.secure();
    final bytes = List<int>.generate(16, (_) => random.nextInt(256));
    return base64UrlEncode(bytes).replaceAll('=', '');
  }

  // ---------------------------------------------------------------------------
  // OIDC Flow
  // ---------------------------------------------------------------------------

  /// Build the SSO URL and launch the browser / in-app web view.
  Future<void> initiateOIDCFlow() async {
    final verifier = generatePKCEVerifier();
    final challenge = generateCodeChallenge(verifier);
    final state = _generateState();

    // Persist for later code exchange
    await _storage.write(key: AppConstants.pkceVerifierKey, value: verifier);
    await _storage.write(key: AppConstants.pkceStateKey, value: state);

    final ssoUrl = Uri(
      scheme: 'https',
      host: 'sso.privatelevelup.dating',
      path: '/oauth2/authorize',
      queryParameters: {
        'response_type': 'code',
        'client_id': 'private_levelup_mobile',
        'redirect_uri': AppConstants.oidcCallbackUri,
        'scope': 'openid profile email',
        'code_challenge': challenge,
        'code_challenge_method': 'S256',
        'state': state,
      },
    );

    if (await canLaunchUrl(ssoUrl)) {
      await launchUrl(ssoUrl, mode: LaunchMode.externalApplication);
    } else {
      throw Exception(
          'Could not launch SSO URL: $ssoUrl / Không thể mở trang đăng nhập.');
    }
  }

  // ---------------------------------------------------------------------------
  // Token exchange
  // ---------------------------------------------------------------------------

  /// Exchange the authorization code for tokens via the backend.
  Future<AuthTokens> handleAuthCallback(String authCode, {String? state}) async {
    // Optionally verify state
    if (state != null) {
      final savedState = await _storage.read(key: AppConstants.pkceStateKey);
      if (savedState != null && savedState != state) {
        throw Exception('Invalid state parameter / Tham số state không hợp lệ.');
      }
    }

    final verifier =
        await _storage.read(key: AppConstants.pkceVerifierKey) ?? '';

    final response = await DioClient.instance.post(
      AppConstants.authCallbackApi,
      data: {
        'code': authCode,
        'code_verifier': verifier,
        'redirect_uri': AppConstants.oidcCallbackUri,
      },
    );

    // Clean up PKCE artifacts
    await _storage.delete(key: AppConstants.pkceVerifierKey);
    await _storage.delete(key: AppConstants.pkceStateKey);

    final tokens = AuthTokens.fromJson(response.data as Map<String, dynamic>);
    await _persistTokens(tokens);
    return tokens;
  }

  // ---------------------------------------------------------------------------
  // Token refresh
  // ---------------------------------------------------------------------------

  Future<AuthTokens?> refreshToken() async {
    final refreshToken =
        await _storage.read(key: AppConstants.refreshTokenKey);
    if (refreshToken == null || refreshToken.isEmpty) return null;

    try {
      final response = await DioClient.instance.post(
        AppConstants.authRefreshApi,
        data: {'refresh_token': refreshToken},
      );
      final tokens =
          AuthTokens.fromJson(response.data as Map<String, dynamic>);
      await _persistTokens(tokens);
      return tokens;
    } on DioException catch (e) {
      if (kDebugMode) debugPrint('[AuthService] Refresh failed: $e');
      return null;
    }
  }

  // ---------------------------------------------------------------------------
  // Sign out
  // ---------------------------------------------------------------------------

  Future<void> signOut() async {
    try {
      await DioClient.instance.post(AppConstants.authSignOutApi);
    } catch (_) {
      // Best-effort: clear local tokens regardless
    }
    await clearTokens();
  }

  // ---------------------------------------------------------------------------
  // Storage helpers
  // ---------------------------------------------------------------------------

  Future<void> _persistTokens(AuthTokens tokens) async {
    await _storage.write(
        key: AppConstants.accessTokenKey, value: tokens.accessToken);
    await _storage.write(
        key: AppConstants.refreshTokenKey, value: tokens.refreshToken);
    await _storage.write(
        key: AppConstants.userIdKey, value: tokens.userId);
    await _storage.write(
        key: AppConstants.userStatusKey, value: tokens.userStatus);
  }

  Future<void> clearTokens() async {
    await _storage.deleteAll();
  }

  Future<String?> getAccessToken() =>
      _storage.read(key: AppConstants.accessTokenKey);

  Future<String?> getUserId() =>
      _storage.read(key: AppConstants.userIdKey);

  Future<String?> getUserStatus() =>
      _storage.read(key: AppConstants.userStatusKey);

  Future<bool> isAuthenticated() async {
    final token = await getAccessToken();
    return token != null && token.isNotEmpty;
  }
}
