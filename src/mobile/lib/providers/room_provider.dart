import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/dio_client.dart';
import '../models/room.dart';

final roomsProvider = FutureProvider.autoDispose<List<FriendRoom>>((ref) async {
  final dio = ref.watch(dioClientProvider);
  final response = await dio.get('/api/v1/friend-rooms');
  final List data = response.data['rooms'] ?? [];
  return data.map((e) => FriendRoom.fromJson(e)).toList();
});

final incomingRequestsProvider = FutureProvider.autoDispose<List<FriendRequest>>((ref) async {
  final dio = ref.watch(dioClientProvider);
  final response = await dio.get('/api/v1/friend-requests/incoming');
  final List data = response.data['requests'] ?? [];
  return data.map((e) => FriendRequest.fromJson(e)).toList();
});

final sentRequestsProvider = FutureProvider.autoDispose<List<FriendRequest>>((ref) async {
  final dio = ref.watch(dioClientProvider);
  final response = await dio.get('/api/v1/friend-requests/sent');
  final List data = response.data['requests'] ?? [];
  return data.map((e) => FriendRequest.fromJson(e)).toList();
});

final messagesProvider = FutureProvider.autoDispose.family<List<Message>, String>((ref, roomId) async {
  final dio = ref.watch(dioClientProvider);
  final response = await dio.get('/api/v1/friend-rooms/$roomId/messages', queryParameters: {'limit': 50});
  final List data = response.data['messages'] ?? [];
  return data.map((e) => Message.fromJson(e)).toList();
});

// Actions
final acceptRequestProvider = Provider((ref) {
  return (String requestId) async {
    final dio = ref.read(dioClientProvider);
    final response = await dio.put('/api/v1/friend-requests/$requestId/accept');
    ref.invalidate(incomingRequestsProvider);
    ref.invalidate(roomsProvider);
    return response.data;
  };
});

final declineRequestProvider = Provider((ref) {
  return (String requestId) async {
    final dio = ref.read(dioClientProvider);
    await dio.put('/api/v1/friend-requests/$requestId/decline');
    ref.invalidate(incomingRequestsProvider);
  };
});

final sendRequestProvider = Provider((ref) {
  return (String receiverId, String introMessage) async {
    final dio = ref.read(dioClientProvider);
    await dio.post('/api/v1/friend-requests', data: {
      'receiver_id': receiverId,
      'intro_message': introMessage,
    });
  };
});

final sendMessageProvider = Provider((ref) {
  return (String roomId, String content) async {
    final dio = ref.read(dioClientProvider);
    final response = await dio.post('/api/v1/friend-rooms/$roomId/messages', data: {
      'content': content,
      'content_type': 'text',
    });
    ref.invalidate(messagesProvider(roomId));
    return response.data;
  };
});
