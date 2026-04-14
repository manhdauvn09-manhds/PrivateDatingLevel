class AppConstants {
  AppConstants._();

  // Base URLs
  static const String baseUrl = 'http://localhost';
  static const String prodBaseUrl = 'https://api.privatelevelup.dating';
  static const String wsUrl = 'ws://localhost/ws';
  static const String prodWsUrl = 'wss://api.privatelevelup.dating/ws';

  // Secure storage keys
  static const String accessTokenKey = 'access_token';
  static const String refreshTokenKey = 'refresh_token';
  static const String userIdKey = 'user_id';
  static const String userStatusKey = 'user_status';
  static const String pkceVerifierKey = 'pkce_code_verifier';
  static const String pkceStateKey = 'pkce_state';

  // OIDC / Auth
  static const String appScheme = 'privatelevelup';
  static const String appHost = 'app.privatelevelup.dating';
  static const String authCallbackPath = '/auth/callback';
  static const String oidcCallbackUri =
      'https://app.privatelevelup.dating/auth/callback';

  // API paths
  static const String authCallbackApi = '/api/v1/auth/callback';
  static const String authRefreshApi = '/api/v1/auth/refresh';
  static const String authSignOutApi = '/api/v1/auth/sign-out';
  static const String profileMeApi = '/api/v1/profile/me';
  static const String profileInterestsApi = '/api/v1/profile/interests';
  static const String suggestionsApi = '/api/v1/suggestions';
  static const String friendRoomsApi = '/api/v1/friend-rooms';
  static const String activeFriendsApi = '/api/v1/friend-rooms/active';
  static const String incomingRequestsApi = '/api/v1/friend-rooms/requests/incoming';
  static const String sentRequestsApi = '/api/v1/friend-rooms/requests/sent';

  // UI constants
  static const int nicknameMinLength = 3;
  static const int nicknameMaxLength = 32;
  static const int bioMaxLength = 200;
  static const int maxInterestChips = 3;
  static const double cardBorderRadius = 16.0;
  static const double avatarRadius = 28.0;

  // Age buckets
  static const List<String> ageBuckets = [
    '18-22', '23-27', '28-32', '33-37', '38-42', '43-47', '48-52', '53+',
  ];

  // Goals
  static const Map<String, String> goalLabels = {
    'friendship': 'Kết bạn / Friendship',
    'serious': 'Nghiêm túc / Serious',
    'casual_chat': 'Trò chuyện / Casual Chat',
    'undecided': 'Chưa biết / Undecided',
  };

  // Gender identities
  static const Map<String, String> genderLabels = {
    'male': 'Nam / Male',
    'female': 'Nữ / Female',
    'non_binary': 'Phi nhị phân / Non-binary',
    'other': 'Khác / Other',
  };
}
