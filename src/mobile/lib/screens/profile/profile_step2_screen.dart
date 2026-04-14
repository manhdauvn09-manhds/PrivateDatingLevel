import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../providers/profile_provider.dart';
import '../../models/user.dart';

class ProfileStep2Screen extends ConsumerStatefulWidget {
  const ProfileStep2Screen({super.key});

  @override
  ConsumerState<ProfileStep2Screen> createState() => _ProfileStep2ScreenState();
}

class _ProfileStep2ScreenState extends ConsumerState<ProfileStep2Screen> {
  final Set<int> _selectedIds = {};
  bool _isLoading = false;

  Future<void> _onNext() async {
    if (_selectedIds.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Vui lòng chọn ít nhất 1 sở thích')),
      );
      return;
    }
    setState(() => _isLoading = true);
    try {
      await ref.read(setInterestsProvider)(_selectedIds.toList());
      if (mounted) context.go('/profile/step3');
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Lỗi: $e'), backgroundColor: Colors.red));
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final interestsAsync = ref.watch(allInterestsProvider);

    return Scaffold(
      appBar: AppBar(title: const Text('Sở thích (2/3)'), centerTitle: true),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
            child: LinearProgressIndicator(value: 2 / 3, borderRadius: BorderRadius.circular(4)),
          ),
          Expanded(
            child: interestsAsync.when(
              data: (interests) {
                final byCategory = <String, List<Interest>>{};
                for (final i in interests) {
                  byCategory.putIfAbsent(i.category, () => []).add(i);
                }
                return ListView(
                  padding: const EdgeInsets.all(16),
                  children: byCategory.entries.map((entry) {
                    return Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Padding(
                          padding: const EdgeInsets.only(bottom: 8, top: 16),
                          child: Text(entry.key.toUpperCase(),
                              style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Colors.grey)),
                        ),
                        Wrap(
                          spacing: 8,
                          runSpacing: 8,
                          children: entry.value.map((interest) {
                            final selected = _selectedIds.contains(interest.interestId);
                            return FilterChip(
                              selected: selected,
                              label: Text('${interest.icon} ${interest.nameVI.isNotEmpty ? interest.nameVI : interest.name}'),
                              onSelected: (_selectedIds.length >= 10 && !selected)
                                  ? null
                                  : (val) => setState(() {
                                        if (val) _selectedIds.add(interest.interestId);
                                        else _selectedIds.remove(interest.interestId);
                                      }),
                            );
                          }).toList(),
                        ),
                      ],
                    );
                  }).toList(),
                );
              },
              loading: () => const Center(child: CircularProgressIndicator()),
              error: (e, _) => Center(child: Text('Lỗi: $e')),
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              children: [
                Text('Đã chọn: ${_selectedIds.length}/10', style: const TextStyle(color: Colors.grey)),
                const SizedBox(height: 8),
                SizedBox(
                  width: double.infinity,
                  height: 52,
                  child: ElevatedButton(
                    onPressed: _isLoading ? null : _onNext,
                    style: ElevatedButton.styleFrom(shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14))),
                    child: _isLoading ? const CircularProgressIndicator(color: Colors.white) : const Text('Tiếp theo →'),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
