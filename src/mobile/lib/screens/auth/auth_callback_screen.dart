import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../providers/auth_provider.dart';

class AuthCallbackScreen extends ConsumerStatefulWidget {
  final String? authCode;
  final String? error;

  const AuthCallbackScreen({super.key, this.authCode, this.error});

  @override
  ConsumerState<AuthCallbackScreen> createState() => _AuthCallbackScreenState();
}

class _AuthCallbackScreenState extends ConsumerState<AuthCallbackScreen> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _processCallback());
  }

  Future<void> _processCallback() async {
    if (widget.error != null) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Lỗi xác thực: ${widget.error}'), backgroundColor: Colors.red),
        );
        context.go('/sign-in');
      }
      return;
    }

    if (widget.authCode == null) {
      if (mounted) context.go('/sign-in');
      return;
    }

    final nextScreen = await ref.read(authProvider.notifier).handleCallback(widget.authCode!);
    if (mounted) {
      context.go(nextScreen ?? '/home');
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            const CircularProgressIndicator(),
            const SizedBox(height: 24),
            Text('Đang xác thực...', style: Theme.of(context).textTheme.titleMedium),
          ],
        ),
      ),
    );
  }
}
