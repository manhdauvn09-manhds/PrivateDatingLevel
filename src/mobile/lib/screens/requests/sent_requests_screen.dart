import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../providers/room_provider.dart';
import '../../models/room.dart';
import '../../widgets/bottom_nav_bar.dart';

class SentRequestsScreen extends ConsumerWidget {
  const SentRequestsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final requestsAsync = ref.watch(sentRequestsProvider);

    return Scaffold(
      appBar: AppBar(title: const Text('Lời mời đã gửi'), centerTitle: true),
      body: RefreshIndicator(
        onRefresh: () async => ref.invalidate(sentRequestsProvider),
        child: requestsAsync.when(
          data: (requests) => requests.isEmpty
              ? const Center(child: Text('Chưa có lời mời nào được gửi', style: TextStyle(color: Colors.grey)))
              : ListView.separated(
                  padding: const EdgeInsets.all(16),
                  itemCount: requests.length,
                  separatorBuilder: (_, __) => const SizedBox(height: 8),
                  itemBuilder: (_, index) => _SentRequestTile(request: requests[index]),
                ),
          loading: () => const Center(child: CircularProgressIndicator()),
          error: (e, _) => Center(child: Text('Lỗi: $e')),
        ),
      ),
      bottomNavigationBar: const AppBottomNavBar(currentIndex: 2),
    );
  }
}

class _SentRequestTile extends StatelessWidget {
  final FriendRequest request;
  const _SentRequestTile({required this.request});

  Color _statusColor(String status) {
    switch (status) {
      case 'accepted': return Colors.green;
      case 'declined': return Colors.red;
      case 'expired': return Colors.grey;
      default: return Colors.orange;
    }
  }

  String _statusLabel(String status) {
    switch (status) {
      case 'accepted': return 'Đã chấp nhận';
      case 'declined': return 'Đã từ chối';
      case 'expired': return 'Đã hết hạn';
      case 'cancelled': return 'Đã hủy';
      default: return 'Đang chờ';
    }
  }

  @override
  Widget build(BuildContext context) {
    return ListTile(
      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      tileColor: Theme.of(context).colorScheme.surface,
      leading: CircleAvatar(
        child: Text(request.receiverNickname.isNotEmpty ? request.receiverNickname[0].toUpperCase() : '?'),
      ),
      title: Text(request.receiverNickname, style: const TextStyle(fontWeight: FontWeight.w600)),
      subtitle: request.introMessage.isNotEmpty
          ? Text(request.introMessage, maxLines: 1, overflow: TextOverflow.ellipsis)
          : null,
      trailing: Chip(
        label: Text(_statusLabel(request.status), style: const TextStyle(fontSize: 11)),
        backgroundColor: _statusColor(request.status).withOpacity(0.1),
        side: BorderSide(color: _statusColor(request.status)),
        labelStyle: TextStyle(color: _statusColor(request.status)),
      ),
    );
  }
}
