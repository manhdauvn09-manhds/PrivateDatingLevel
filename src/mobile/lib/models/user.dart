class Interest {
  final int interestId;
  final String name;
  final String nameVI;
  final String category;
  final String? icon;

  const Interest({
    required this.interestId,
    required this.name,
    required this.nameVI,
    required this.category,
    this.icon,
  });

  factory Interest.fromJson(Map<String, dynamic> json) {
    return Interest(
      interestId: (json['interest_id'] as num).toInt(),
      name: json['name'] as String,
      nameVI: (json['name_vi'] as String?) ?? (json['name'] as String),
      category: (json['category'] as String?) ?? '',
      icon: json['icon'] as String?,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'interest_id': interestId,
      'name': name,
      'name_vi': nameVI,
      'category': category,
      if (icon != null) 'icon': icon,
    };
  }

  @override
  String toString() => name;

  @override
  bool operator ==(Object other) =>
      identical(this, other) ||
      other is Interest &&
          runtimeType == other.runtimeType &&
          interestId == other.interestId;

  @override
  int get hashCode => interestId.hashCode;
}

class UserProfile {
  final String userId;
  final String nickname;
  final String? avatarUrl;
  final String ageBucket;
  final String genderIdentity;
  final String goal;
  final String status;
  final int profileCompleteness;
  final List<Interest> interests;
  final String? bio;
  final String? lastActiveAt;
  final bool isVerified;

  const UserProfile({
    required this.userId,
    required this.nickname,
    this.avatarUrl,
    required this.ageBucket,
    required this.genderIdentity,
    required this.goal,
    required this.status,
    required this.profileCompleteness,
    required this.interests,
    this.bio,
    this.lastActiveAt,
    this.isVerified = false,
  });

  factory UserProfile.fromJson(Map<String, dynamic> json) {
    final interestsJson = json['interests'] as List<dynamic>? ?? [];
    return UserProfile(
      userId: json['user_id'] as String,
      nickname: json['nickname'] as String,
      avatarUrl: json['avatar_url'] as String?,
      ageBucket: (json['age_bucket'] as String?) ?? '',
      genderIdentity: (json['gender_identity'] as String?) ?? '',
      goal: (json['goal'] as String?) ?? 'undecided',
      status: (json['status'] as String?) ?? 'active',
      profileCompleteness: (json['profile_completeness'] as num?)?.toInt() ?? 0,
      interests: interestsJson
          .map((e) => Interest.fromJson(e as Map<String, dynamic>))
          .toList(),
      bio: json['bio'] as String?,
      lastActiveAt: json['last_active_at'] as String?,
      isVerified: (json['is_verified'] as bool?) ?? false,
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
      'status': status,
      'profile_completeness': profileCompleteness,
      'interests': interests.map((e) => e.toJson()).toList(),
      if (bio != null) 'bio': bio,
      if (lastActiveAt != null) 'last_active_at': lastActiveAt,
      'is_verified': isVerified,
    };
  }

  UserProfile copyWith({
    String? userId,
    String? nickname,
    String? avatarUrl,
    String? ageBucket,
    String? genderIdentity,
    String? goal,
    String? status,
    int? profileCompleteness,
    List<Interest>? interests,
    String? bio,
    String? lastActiveAt,
    bool? isVerified,
  }) {
    return UserProfile(
      userId: userId ?? this.userId,
      nickname: nickname ?? this.nickname,
      avatarUrl: avatarUrl ?? this.avatarUrl,
      ageBucket: ageBucket ?? this.ageBucket,
      genderIdentity: genderIdentity ?? this.genderIdentity,
      goal: goal ?? this.goal,
      status: status ?? this.status,
      profileCompleteness: profileCompleteness ?? this.profileCompleteness,
      interests: interests ?? this.interests,
      bio: bio ?? this.bio,
      lastActiveAt: lastActiveAt ?? this.lastActiveAt,
      isVerified: isVerified ?? this.isVerified,
    );
  }

  bool get isProfileComplete => profileCompleteness >= 80;
}

class ProfileUpdateRequest {
  final String? nickname;
  final String? bio;
  final String? goal;
  final String? genderIdentity;
  final String? ageBucket;
  final List<int>? interestIds;

  const ProfileUpdateRequest({
    this.nickname,
    this.bio,
    this.goal,
    this.genderIdentity,
    this.ageBucket,
    this.interestIds,
  });

  Map<String, dynamic> toJson() {
    return {
      if (nickname != null) 'nickname': nickname,
      if (bio != null) 'bio': bio,
      if (goal != null) 'goal': goal,
      if (genderIdentity != null) 'gender_identity': genderIdentity,
      if (ageBucket != null) 'age_bucket': ageBucket,
      if (interestIds != null) 'interest_ids': interestIds,
    };
  }
}
