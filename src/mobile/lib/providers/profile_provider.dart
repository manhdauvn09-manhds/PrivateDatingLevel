import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/dio_client.dart';
import '../models/user.dart';

final myProfileProvider = FutureProvider.autoDispose<UserProfile>((ref) async {
  final dio = ref.watch(dioClientProvider);
  final response = await dio.get('/api/v1/profile/me');
  return UserProfile.fromJson(response.data['user']);
});

final allInterestsProvider = FutureProvider.autoDispose<List<Interest>>((ref) async {
  final dio = ref.watch(dioClientProvider);
  final response = await dio.get('/api/v1/profile/interests');
  final List data = response.data['interests'] ?? [];
  return data.map((e) => Interest.fromJson(e)).toList();
});

final publicProfileProvider = FutureProvider.autoDispose.family<UserProfile, String>((ref, userId) async {
  final dio = ref.watch(dioClientProvider);
  final response = await dio.get('/api/v1/profile/$userId');
  return UserProfile.fromJson(response.data);
});

// Update profile action
final updateProfileProvider = Provider((ref) {
  return (Map<String, dynamic> data) async {
    final dio = ref.read(dioClientProvider);
    await dio.put('/api/v1/profile/me', data: data);
    ref.invalidate(myProfileProvider);
  };
});

final setInterestsProvider = Provider((ref) {
  return (List<int> interestIds) async {
    final dio = ref.read(dioClientProvider);
    await dio.put('/api/v1/profile/interests', data: {'interest_ids': interestIds});
    ref.invalidate(myProfileProvider);
  };
});

final setPreferencesProvider = Provider((ref) {
  return (Map<String, dynamic> data) async {
    final dio = ref.read(dioClientProvider);
    await dio.put('/api/v1/profile/preferences', data: data);
    ref.invalidate(myProfileProvider);
  };
});
