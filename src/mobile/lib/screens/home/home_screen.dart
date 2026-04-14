import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:cached_network_image/cached_network_image.dart';
import '../../providers/suggestions_provider.dart';
import '../../models/suggestion.dart';
import '../../widgets/bottom_nav_bar.dart';
import '../../widgets/suggestion_card.dart';

class HomeScreen extends ConsumerWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final suggestionsAsync = ref.watch(suggestionsProvider);
    final activeFriendsAsync = ref.watch(activeFriendsProvider);

    return Scaffold(
      body: SafeArea(
        child: RefreshIndicator(
          onRefresh: () async {
            ref.invalidate(suggestionsProvider);
            ref.invalidate(activeFriendsProvider);
          },
          child: CustomScrollView(
            slivers: [
              // App Bar
              SliverAppBar(
                floating: true,
                title: const Text('Private LevelUp', style: TextStyle(fontWeight: FontWeight.bold)),
                actions: [
                  IconButton(icon: const Icon(Icons.tune_rounded), onPressed: () {}),
                  IconButton(icon: const Icon(Icons.settings_rounded), onPressed: () {}),
                ],
              ),

              // Active Friends Section
              SliverToBoxAdapter(
                child: activeFriendsAsync.when(
                  data: (friends) => friends.isEmpty
                      ? const SizedBox.shrink()
                      : _ActiveFriendsRow(friends: friends),
                  loading: () => const SizedBox(height: 80, child: Center(child: LinearProgressIndicator())),
                  error: (_, __) => const SizedBox.shrink(),
                ),
              ),

              // Section Header
              const SliverToBoxAdapter(
                child: Padding(
                  padding: EdgeInsets.fromLTRB(16, 16, 16, 8),
                  child: Row(
                    children: [
                      Expanded(child: Divider()),
                      Padding(
                        padding: EdgeInsets.symmetric(horizontal: 12),
                        child: Text('Gợi ý cho bạn', style: TextStyle(fontWeight: FontWeight.w600)),
                      ),
                      Expanded(child: Divider()),
                    ],
                  ),
                ),
              ),

              // Suggestions
              suggestionsAsync.when(
                data: (data) => data.suggestions.isEmpty
                    ? const SliverFillRemaining(
                        child: Center(
                          child: Column(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              Icon(Icons.search_off_rounded, size: 64, color: Colors.grey),
                              SizedBox(height: 16),
                              Text('Không có gợi ý mới.\nThử lại sau!', textAlign: TextAlign.center),
                            ],
                          ),
                        ),
                      )
                    : SliverList(
                        delegate: SliverChildBuilderDelegate(
                          (context, index) => Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                            child: SuggestionCardWidget(
                              card: data.suggestions[index],
                              onTap: () => context.push('/profile/${data.suggestions[index].userId}'),
                              onLike: () => ref.read(recordLikeProvider)(data.suggestions[index].userId),
                              onSkip: () => ref.read(recordSkipProvider)(data.suggestions[index].userId),
                            ),
                          ),
                          childCount: data.suggestions.length,
                        ),
                      ),
                loading: () => SliverList(
                  delegate: SliverChildBuilderDelegate(
                    (_, __) => const Padding(
                      padding: EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                      child: _SkeletonCard(),
                    ),
                    childCount: 3,
                  ),
                ),
                error: (error, _) => SliverFillRemaining(
                  child: Center(
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        const Icon(Icons.wifi_off_rounded, size: 64, color: Colors.grey),
                        const SizedBox(height: 16),
                        const Text('Lỗi kết nối. Thử lại?'),
                        const SizedBox(height: 12),
                        ElevatedButton(
                          onPressed: () => ref.invalidate(suggestionsProvider),
                          child: const Text('Thử lại'),
                        ),
                      ],
                    ),
                  ),
                ),
              ),

              const SliverPadding(padding: EdgeInsets.only(bottom: 16)),
            ],
          ),
        ),
      ),
      bottomNavigationBar: const AppBottomNavBar(currentIndex: 0),
    );
  }
}

class _ActiveFriendsRow extends StatelessWidget {
  final List<ActiveFriend> friends;
  const _ActiveFriendsRow({required this.friends});

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Padding(
          padding: EdgeInsets.fromLTRB(16, 16, 16, 8),
          child: Text('Bạn bè đang online', style: TextStyle(fontWeight: FontWeight.w600)),
        ),
        SizedBox(
          height: 80,
          child: ListView.builder(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 12),
            itemCount: friends.length,
            itemBuilder: (context, index) {
              final friend = friends[index];
              return Padding(
                padding: const EdgeInsets.symmetric(horizontal: 6),
                child: GestureDetector(
                  onTap: () => context.push('/rooms/${friend.roomId}?nickname=${friend.nickname}'),
                  child: Column(
                    children: [
                      Stack(
                        children: [
                          CircleAvatar(
                            radius: 28,
                            backgroundImage: friend.avatarKey.isNotEmpty
                                ? CachedNetworkImageProvider(friend.avatarKey)
                                : null,
                            child: friend.avatarKey.isEmpty
                                ? Text(friend.nickname[0].toUpperCase())
                                : null,
                          ),
                          if (friend.isOnline)
                            Positioned(
                              right: 0,
                              bottom: 0,
                              child: Container(
                                width: 14,
                                height: 14,
                                decoration: BoxDecoration(
                                  color: Colors.green,
                                  shape: BoxShape.circle,
                                  border: Border.all(color: Colors.white, width: 2),
                                ),
                              ),
                            ),
                        ],
                      ),
                      const SizedBox(height: 4),
                      SizedBox(
                        width: 56,
                        child: Text(
                          friend.nickname,
                          style: const TextStyle(fontSize: 11),
                          overflow: TextOverflow.ellipsis,
                          textAlign: TextAlign.center,
                        ),
                      ),
                    ],
                  ),
                ),
              );
            },
          ),
        ),
      ],
    );
  }
}

class _SkeletonCard extends StatelessWidget {
  const _SkeletonCard();

  @override
  Widget build(BuildContext context) {
    return Container(
      height: 200,
      decoration: BoxDecoration(
        color: Colors.grey[200],
        borderRadius: BorderRadius.circular(16),
      ),
    );
  }
}
