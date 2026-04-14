import 'package:flutter/material.dart';
import 'package:cached_network_image/cached_network_image.dart';
import '../models/suggestion.dart';

class SuggestionCardWidget extends StatelessWidget {
  final SuggestionCard card;
  final VoidCallback onTap;
  final VoidCallback onLike;
  final VoidCallback onSkip;

  const SuggestionCardWidget({
    super.key,
    required this.card,
    required this.onTap,
    required this.onLike,
    required this.onSkip,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return GestureDetector(
      onTap: onTap,
      child: Card(
        elevation: 3,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        clipBehavior: Clip.antiAlias,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Avatar header
            Stack(
              children: [
                SizedBox(
                  height: 180,
                  width: double.infinity,
                  child: (card.avatarUrl ?? '').isNotEmpty
                      ? CachedNetworkImage(imageUrl: card.avatarUrl!, fit: BoxFit.cover)
                      : Container(
                          color: theme.colorScheme.primaryContainer,
                          child: Center(
                            child: Text(
                              card.nickname[0].toUpperCase(),
                              style: TextStyle(fontSize: 72, color: theme.colorScheme.onPrimaryContainer),
                            ),
                          ),
                        ),
                ),
                // Compatibility badge
                Positioned(
                  top: 12, right: 12,
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                    decoration: BoxDecoration(
                      color: _compatibilityColor(card.compatibilityScore),
                      borderRadius: BorderRadius.circular(20),
                    ),
                    child: Text(
                      '${card.compatibilityScore}% phù hợp',
                      style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 12),
                    ),
                  ),
                ),
              ],
            ),

            // Info section
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 14, 16, 8),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Text(card.nickname, style: theme.textTheme.titleLarge?.copyWith(fontWeight: FontWeight.bold)),
                      const SizedBox(width: 8),
                      if (card.ageBucket.isNotEmpty)
                        Text(card.ageBucket, style: TextStyle(color: theme.colorScheme.onSurface.withOpacity(0.5))),
                    ],
                  ),
                  const SizedBox(height: 8),
                  if (card.sharedInterests.isNotEmpty)
                    Wrap(
                      spacing: 6,
                      runSpacing: 4,
                      children: card.sharedInterests.take(3).map((i) => Chip(
                        label: Text('${i.icon} ${i.nameVI.isNotEmpty ? i.nameVI : i.name}',
                            style: const TextStyle(fontSize: 12)),
                        materialTapTargetSize: MaterialTapTargetSize.shrinkWrap,
                        padding: EdgeInsets.zero,
                        visualDensity: VisualDensity.compact,
                      )).toList(),
                    ),
                ],
              ),
            ),

            // Action buttons
            Padding(
              padding: const EdgeInsets.fromLTRB(12, 0, 12, 14),
              child: Row(
                children: [
                  // Skip
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: onSkip,
                      icon: const Icon(Icons.close_rounded, color: Colors.grey),
                      label: const Text('Bỏ qua', style: TextStyle(color: Colors.grey)),
                      style: OutlinedButton.styleFrom(
                        side: const BorderSide(color: Colors.grey),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  // Like
                  Expanded(
                    child: ElevatedButton.icon(
                      onPressed: onLike,
                      icon: const Icon(Icons.favorite_rounded, size: 18),
                      label: const Text('Thích'),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: Colors.pinkAccent,
                        foregroundColor: Colors.white,
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Color _compatibilityColor(int score) {
    if (score >= 80) return Colors.green;
    if (score >= 60) return Colors.orange;
    return Colors.grey;
  }
}
