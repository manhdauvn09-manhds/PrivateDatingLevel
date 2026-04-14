import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../providers/profile_provider.dart';

class ProfileStep1Screen extends ConsumerStatefulWidget {
  const ProfileStep1Screen({super.key});

  @override
  ConsumerState<ProfileStep1Screen> createState() => _ProfileStep1ScreenState();
}

class _ProfileStep1ScreenState extends ConsumerState<ProfileStep1Screen> {
  final _formKey = GlobalKey<FormState>();
  final _nicknameCtrl = TextEditingController();
  final _bioCtrl = TextEditingController();
  String _goal = 'undecided';
  String _gender = 'male';
  String _ageBucket = '25-30';
  bool _isLoading = false;

  @override
  void dispose() {
    _nicknameCtrl.dispose();
    _bioCtrl.dispose();
    super.dispose();
  }

  Future<void> _onNext() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() => _isLoading = true);
    try {
      final updateProfile = ref.read(updateProfileProvider);
      await updateProfile({
        'nickname': _nicknameCtrl.text.trim(),
        'bio': _bioCtrl.text.trim(),
        'goal': _goal,
        'gender_identity': _gender,
      });
      if (mounted) context.go('/profile/step2');
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Lỗi: $e'), backgroundColor: Colors.red),
        );
      }
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Thiết lập hồ sơ (1/3)'), centerTitle: true),
      body: Form(
        key: _formKey,
        child: ListView(
          padding: const EdgeInsets.all(24),
          children: [
            // Progress
            LinearProgressIndicator(value: 1 / 3, borderRadius: BorderRadius.circular(4)),
            const SizedBox(height: 24),

            Text('Thông tin cơ bản', style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.bold)),
            const SizedBox(height: 24),

            // Nickname
            TextFormField(
              controller: _nicknameCtrl,
              decoration: const InputDecoration(
                labelText: 'Nickname *',
                hintText: 'Tên hiển thị (3-32 ký tự)',
                prefixIcon: Icon(Icons.person_outline),
              ),
              validator: (v) {
                if (v == null || v.trim().length < 3) return 'Nickname phải từ 3 ký tự';
                if (v.trim().length > 32) return 'Nickname tối đa 32 ký tự';
                return null;
              },
            ),
            const SizedBox(height: 16),

            // Bio
            TextFormField(
              controller: _bioCtrl,
              maxLines: 3,
              maxLength: 200,
              decoration: const InputDecoration(
                labelText: 'Giới thiệu bản thân',
                hintText: 'Viết vài dòng về bạn...',
                prefixIcon: Icon(Icons.edit_note_rounded),
              ),
            ),
            const SizedBox(height: 16),

            // Goal
            DropdownButtonFormField<String>(
              value: _goal,
              decoration: const InputDecoration(
                labelText: 'Mục tiêu',
                prefixIcon: Icon(Icons.flag_outlined),
              ),
              items: const [
                DropdownMenuItem(value: 'friendship', child: Text('Kết bạn')),
                DropdownMenuItem(value: 'serious', child: Text('Nghiêm túc')),
                DropdownMenuItem(value: 'casual_chat', child: Text('Trò chuyện vui')),
                DropdownMenuItem(value: 'undecided', child: Text('Chưa quyết định')),
              ],
              onChanged: (v) => setState(() => _goal = v!),
            ),
            const SizedBox(height: 16),

            // Gender
            DropdownButtonFormField<String>(
              value: _gender,
              decoration: const InputDecoration(
                labelText: 'Giới tính',
                prefixIcon: Icon(Icons.wc_rounded),
              ),
              items: const [
                DropdownMenuItem(value: 'male', child: Text('Nam')),
                DropdownMenuItem(value: 'female', child: Text('Nữ')),
                DropdownMenuItem(value: 'non_binary', child: Text('Non-binary')),
                DropdownMenuItem(value: 'other', child: Text('Khác')),
              ],
              onChanged: (v) => setState(() => _gender = v!),
            ),
            const SizedBox(height: 40),

            // Next button
            SizedBox(
              width: double.infinity,
              height: 52,
              child: ElevatedButton(
                onPressed: _isLoading ? null : _onNext,
                style: ElevatedButton.styleFrom(
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                ),
                child: _isLoading
                    ? const CircularProgressIndicator(color: Colors.white)
                    : const Text('Tiếp theo →', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600)),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
