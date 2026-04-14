import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'core/theme.dart';
import 'providers/auth_provider.dart';
import 'screens/auth/splash_screen.dart';
import 'screens/auth/sign_in_screen.dart';
import 'screens/auth/auth_callback_screen.dart';
import 'screens/auth/verification_pending_screen.dart';
import 'screens/auth/account_deactivated_screen.dart';
import 'screens/profile/profile_step1_screen.dart';
import 'screens/profile/profile_step2_screen.dart';
import 'screens/profile/profile_step3_screen.dart';
import 'screens/home/home_screen.dart';
import 'screens/requests/incoming_requests_screen.dart';
import 'screens/requests/sent_requests_screen.dart';
import 'screens/room/chat_room_screen.dart';
import 'screens/profile/profile_preview_screen.dart';

final _rootNavigatorKey = GlobalKey<NavigatorState>();

final routerProvider = Provider<GoRouter>((ref) {
  final authState = ref.watch(authProvider);

  return GoRouter(
    navigatorKey: _rootNavigatorKey,
    initialLocation: '/splash',
    redirect: (context, state) {
      final isAuthenticated = authState.status == AuthStatus.authenticated;
      final isLoading = authState.status == AuthStatus.unknown;

      if (isLoading) return '/splash';

      final publicRoutes = ['/splash', '/sign-in', '/onboarding', '/auth/callback'];
      final isPublicRoute = publicRoutes.any((r) => state.matchedLocation.startsWith(r));

      if (!isAuthenticated && !isPublicRoute) return '/sign-in';
      if (isAuthenticated && state.matchedLocation == '/sign-in') return '/home';

      return null;
    },
    routes: [
      GoRoute(path: '/splash', builder: (_, __) => const SplashScreen()),
      GoRoute(path: '/sign-in', builder: (_, __) => const SignInScreen()),
      GoRoute(
        path: '/auth/callback',
        builder: (_, state) {
          final code = state.uri.queryParameters['code'];
          final error = state.uri.queryParameters['error'];
          return AuthCallbackScreen(authCode: code, error: error);
        },
      ),
      GoRoute(path: '/verification-pending', builder: (_, __) => const VerificationPendingScreen()),
      GoRoute(path: '/account-deactivated', builder: (_, __) => const AccountDeactivatedScreen()),
      GoRoute(path: '/profile/step1', builder: (_, __) => const ProfileStep1Screen()),
      GoRoute(path: '/profile/step2', builder: (_, __) => const ProfileStep2Screen()),
      GoRoute(path: '/profile/step3', builder: (_, __) => const ProfileStep3Screen()),
      GoRoute(path: '/home', builder: (_, __) => const HomeScreen()),
      GoRoute(
        path: '/profile/:userId',
        builder: (_, state) => ProfilePreviewScreen(userId: state.pathParameters['userId']!),
      ),
      GoRoute(path: '/requests/incoming', builder: (_, __) => const IncomingRequestsScreen()),
      GoRoute(path: '/requests/sent', builder: (_, __) => const SentRequestsScreen()),
      GoRoute(
        path: '/rooms/:roomId',
        builder: (_, state) => ChatRoomScreen(
          roomId: state.pathParameters['roomId']!,
          partnerNickname: state.uri.queryParameters['nickname'] ?? '',
        ),
      ),
    ],
    errorBuilder: (_, state) => Scaffold(
      body: Center(child: Text('Page not found: ${state.error}')),
    ),
  );
});

class AppRoot extends ConsumerWidget {
  const AppRoot({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final router = ref.watch(routerProvider);
    return MaterialApp.router(
      title: 'Private LevelUp Dating',
      theme: AppTheme.lightTheme,
      darkTheme: AppTheme.darkTheme,
      themeMode: ThemeMode.system,
      routerConfig: router,
      debugShowCheckedModeBanner: false,
    );
  }
}
