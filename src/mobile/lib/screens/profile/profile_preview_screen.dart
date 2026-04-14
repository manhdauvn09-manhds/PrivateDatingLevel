import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:cached_network_image/cached_network_image.dart';
import '../../providers/profile_provider.dart';
import '../../providers/room_provider.dart';

class ProfilePreviewScreen extends ConsumerStatefulWidget {
  final String userId;
  const ProfilePreviewScreen({super.key, required this.userId});

  @override
  ConsumerState<ProfilePreviewScreen> createState() => _ProfilePreviewScreenState();
}

class _ProfilePreviewScreenState extends ConsumerState<ProfilePreviewScreen> {
  bool _isSending = false;
  final _introCtrl = TextEditingController();

  @override
  void dispose() { _introCtrl.dispose(); super.dispose(); }

  Future<void> _sendRequest() async {
    setState(() => _isSending = true);
    try {
      await ref.read(sendRequestProvider)(widget.userId, _introCtrl.text.trim());
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Đã gửi lời mời!'), backgroundColor: Colors.green));
        Navigator.of(context).pop();
      }
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Lỗi: $e'), backgroundColor: Colors.red));
    } finally {
      if (mounted) setState(() => _isSending = false);
    }
  }

  void _showSendRequestSheet() {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(20))),
      builder: (ctx) => Padding(
        padding: EdgeInsets.only(left: 24, right: 24, top: 24, bottom: MediaQuery.of(ctx).viewInsets.bottom + 24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Text('Gửi lời mời làm quen', style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
            const SizedBox(height: 16),
            TextField(
              controller: _introCtrl,
              maxLength: 200,
              decoration: const InputDecoration(hintText: 'Lời nhắn ngắn (không bắt buộc)...'),
              maxLines: 3,
            ),
            const SizedBox(height: 16),
            SizedBox(
              width: double.infinity,
              child: ElevatedButton(
                onPressed: _isSending ? null : () { Navigator.pop(ctx); _sendRequest(); },
                child: const Text('Gửi lời mời'),
              ),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final profileAsync = ref.watch(publicProfileProvider(widget.userId));

    return Scaffold(
      body: profileAsync.when(
        data: (profile) => CustomScrollView(
          slivers: [
            SliverAppBar(
              expandedHeight: 280,
              pinned: true,
              flexibleSpace: FlexibleSpaceBar(
                background: profile.avatarUrl.isNotEmpty
                    ? CachedNetworkImage(imageUrl: profile.avatarUrl, fit: BoxFit.cover)
                    : Container(
                        color: Theme.of(context).colorScheme.primaryContainer,
                        child: Center(
                          child: Text(profile.nickname[0].toUpperCase(),
                              style: const TextStyle(fontSize: 80, color: Colors.white)),
                        ),
                      ),
              ),
            ),
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.all(20),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(profile.nickname, style: Theme.of(context).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.bold)),
                    const SizedBox(height: 8),
                    Row(
                      children: [
                        Chip(label: Text(profile.ageBucket)),
                        const SizedBox(width: 8),
                        Chip(label: Text(profile.genderIdentity)),
                        const SizedBox(width: 8),
                        Chip(label: Text(profile.goal)),
                      ],
                    ),
                    if (profile.bio.isNotEmpty) ...[
                      const SizedBox(height: 16),
                      Text(profile.bio, style: Theme.of(context).textTheme.bodyLarge),
                    ],
                    if (profile.interests.isNotEmpty) ...[
                      const SizedBox(height: 20),
                      const Text('Sở thích', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
                      const SizedBox(height: 8),
                      Wrap(
                        spacing: 8, runSpacing: 8,
                        children: profile.interests.map((i) => Chip(
                          label: Text('${i.icon} ${i.nameVI.isNotEmpty ? i.nameVI : i.name}'),
                        )).toList(),
                      ),
                    ],
                    const SizedBox(height: 32),
                    SizedBox(
                      width: double.infinity,
                      height: 52,
                      child: ElevatedButton.icon(
                        onPressed: _showSendRequestSheet,
                        icon: const Icon(Icons.favorite_border_rounded),
                        label: const Text('Gửi lời mời làm quen', style: TextStyle(fontSize: 16)),
                        style: ElevatedButton.styleFrom(shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14))),
                      ),
                    ),
                    const SizedBox(height: 40),
                  ],
                ),
              ),
            ),
          ],
        ),
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => Center(child: Text('Lỗi: $e')),
      ),
    );
  }
}
