import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../providers/profile_provider.dart';

class ProfileStep3Screen extends ConsumerStatefulWidget {
  const ProfileStep3Screen({super.key});

  @override
  ConsumerState<ProfileStep3Screen> createState() => _ProfileStep3ScreenState();
}

class _ProfileStep3ScreenState extends ConsumerState<ProfileStep3Screen> {
  String _lookingForGender = 'any';
  String _lookingForAgeMin = '18-24';
  String _lookingForAgeMax = '46+';
  bool _isLoading = false;

  final _ageBuckets = ['18-24', '25-30', '31-35', '36-40', '41-45', '46+'];

  Future<void> _onFinish() async {
    setState(() => _isLoading = true);
    try {
      await ref.read(setPreferencesProvider)({
        'looking_for_gender': _lookingForGender,
        'looking_for_age_min': _lookingForAgeMin,
        'looking_for_age_max': _lookingForAgeMax,
      });
      if (mounted) context.go('/home');
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Lỗi: $e'), backgroundColor: Colors.red));
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Sở thích tìm kiếm (3/3)'), centerTitle: true),
      body: ListView(
        padding: const EdgeInsets.all(24),
        children: [
          LinearProgressIndicator(value: 1.0, borderRadius: BorderRadius.circular(4)),
          const SizedBox(height: 24),

          Text('Bạn muốn tìm ai?', style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.bold)),
          const SizedBox(height: 24),

          DropdownButtonFormField<String>(
            value: _lookingForGender,
            decoration: const InputDecoration(labelText: 'Giới tính tìm kiếm', prefixIcon: Icon(Icons.wc_rounded)),
            items: const [
              DropdownMenuItem(value: 'any', child: Text('Tất cả')),
              DropdownMenuItem(value: 'male', child: Text('Nam')),
              DropdownMenuItem(value: 'female', child: Text('Nữ')),
              DropdownMenuItem(value: 'non_binary', child: Text('Non-binary')),
            ],
            onChanged: (v) => setState(() => _lookingForGender = v!),
          ),
          const SizedBox(height: 16),

          DropdownButtonFormField<String>(
            value: _lookingForAgeMin,
            decoration: const InputDecoration(labelText: 'Độ tuổi tối thiểu', prefixIcon: Icon(Icons.calendar_today)),
            items: _ageBuckets.map((b) => DropdownMenuItem(value: b, child: Text(b))).toList(),
            onChanged: (v) => setState(() => _lookingForAgeMin = v!),
          ),
          const SizedBox(height: 16),

          DropdownButtonFormField<String>(
            value: _lookingForAgeMax,
            decoration: const InputDecoration(labelText: 'Độ tuổi tối đa', prefixIcon: Icon(Icons.calendar_month)),
            items: _ageBuckets.map((b) => DropdownMenuItem(value: b, child: Text(b))).toList(),
            onChanged: (v) => setState(() => _lookingForAgeMax = v!),
          ),
          const SizedBox(height: 40),

          SizedBox(
            width: double.infinity,
            height: 52,
            child: ElevatedButton.icon(
              onPressed: _isLoading ? null : _onFinish,
              icon: const Icon(Icons.check_circle_outline),
              label: _isLoading
                  ? const CircularProgressIndicator(color: Colors.white)
                  : const Text('Hoàn tất & Khám phá!', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600)),
              style: ElevatedButton.styleFrom(shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14))),
            ),
          ),
        ],
      ),
    );
  }
}
