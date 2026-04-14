import 'user.dart';

class SuggestionCard {
  final String userId;
  final String nickname;
  final String? avatarUrl;
  final String ageBucket;
  final String genderIdentity;
  final String goal;
  final int compatibilityScore;
  final List<Interest> sharedInterests;
  final List<Interest> interests;
  final String? bio;
  final bool isOnline;

  const SuggestionCard({
    required this.userId,
    required this.nickname,
    this.avatarUrl,
    required this.ageBucket,
    required this.genderIdentity,
    required this.goal,
    required this.compatibilityScore,
    required this.sharedInterests,
    required this.interests,
    this.bio,
    this.isOnline = false,
  });

  factory SuggestionCard.fromJson(Map<String, dynamic> json) {
    final sharedJson = json['shared_interests'] as List<dynamic>? ?? [];
    final allInterestsJson = json['interests'] as List<dynamic>? ?? [];

    return SuggestionCard(
      userId: json['user_id'] as String,
      nickname: json['nickname'] as String,
      avatarUrl: json['avatar_url'] as String?,
      ageBucket: (json['age_bucket'] as String?) ?? '',
      genderIdentity: (json['gender_identity'] as String?) ?? '',
      goal: (json['goal'] as String?) ?? 'undecided',
      compatibilityScore:
          (json['compatibility_score'] as num?)?.toInt() ?? 0,
      sharedInterests: sharedJson
          .map((e) => Interest.fromJson(e as Map<String, dynamic>))
          .toList(),
      interests: allInterestsJson
          .map((e) => Interest.fromJson(e as Map<String, dynamic>))
          .toList(),
      bio: json['bio'] as String?,
      isOnline: (json['is_online'] as bool?) ?? false,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'user_id': userId,
      'nickname': nickname,
      if (avatarUrl != null) 'avatar_url': avatarUrl,
      'age_bucket': ageBucket,
      'gender_identity': genderIdentity,
      'goal': goal,
      'compatibility_score': compatibilityScore,
      'shared_interests': sharedInterests.map((e) => e.toJson()).toList(),
      'interests': interests.map((e) => e.toJson()).toList(),
      if (bio != null) 'bio': bio,
      'is_online': isOnline,
    };
  }
}

class SuggestionsResponse {
  final List<SuggestionCard> suggestions;
  final int total;
  final int page;
  final int pageSize;

  const SuggestionsResponse({
    required this.suggestions,
    required this.total,
    required this.page,
    required this.pageSize,
  });

  factory SuggestionsResponse.fromJson(Map<String, dynamic> json) {
    final items = json['suggestions'] as List<dynamic>? ??
        json['items'] as List<dynamic>? ??
        [];
    return SuggestionsResponse(
      suggestions: items
          .map((e) => SuggestionCard.fromJson(e as Map<String, dynamic>))
          .toList(),
      total: (json['total'] as num?)?.toInt() ?? 0,
      page: (json['page'] as num?)?.toInt() ?? 1,
      pageSize: (json['page_size'] as num?)?.toInt() ?? 20,
    );
  }
}

class ActiveFriend {
  final String roomId;
  final String userId;
  final String nickname;
  final String? avatarUrl;
  final bool isOnline;
  final String? lastMessage;
  final String? lastMessageAt;
  final int unreadCount;

  const ActiveFriend({
    required this.roomId,
    required this.userId,
    required this.nickname,
    this.avatarUrl,
    required this.isOnline,
    this.lastMessage,
    this.lastMessageAt,
    required this.unreadCount,
  });

  factory ActiveFriend.fromJson(Map<String, dynamic> json) {
    return ActiveFriend(
      roomId: json['room_id'] as String,
      userId: json['user_id'] as String,
      nickname: json['nickname'] as String,
      avatarUrl: json['avatar_url'] as String?,
      isOnline: (json['is_online'] as bool?) ?? false,
      lastMessage: json['last_message'] as String?,
      lastMessageAt: json['last_message_at'] as String?,
      unreadCount: (json['unread_count'] as num?)?.toInt() ?? 0,
    );
  }
}
