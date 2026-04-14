import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/dio_client.dart';
import '../models/suggestion.dart';

final suggestionsProvider = FutureProvider.autoDispose<SuggestionsResponse>((ref) async {
  final dio = ref.watch(dioClientProvider);
  final response = await dio.get('/api/v1/suggestions', queryParameters: {'limit': 20});
  return SuggestionsResponse.fromJson(response.data);
});

final activeFriendsProvider = FutureProvider.autoDispose<List<ActiveFriend>>((ref) async {
  final dio = ref.watch(dioClientProvider);
  final response = await dio.get('/api/v1/friend-rooms/active');
  final List data = response.data['friends'] ?? [];
  return data.map((e) => ActiveFriend.fromJson(e)).toList();
});

// Action providers
final recordLikeProvider = Provider((ref) {
  return (String toUserId) async {
    final dio = ref.read(dioClientProvider);
    await dio.post('/api/v1/interactions/like', data: {'to_user_id': toUserId});
    ref.invalidate(suggestionsProvider);
  };
});

final recordSkipProvider = Provider((ref) {
  return (String toUserId) async {
    final dio = ref.read(dioClientProvider);
    await dio.post('/api/v1/interactions/skip', data: {'to_user_id': toUserId});
  };
});
