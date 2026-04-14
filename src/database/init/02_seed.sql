-- ============================================================
-- SEED DATA — Private LevelUp Dating
-- Run after 01_schema.sql
-- ============================================================

USE dating_zone;

-- ─── Interests ────────────────────────────────────────────────
INSERT IGNORE INTO interests (name, name_vi, category, icon, sort_order) VALUES
-- Tech
('Programming',   'Lập trình',       'tech',      '💻', 1),
('Gaming',        'Game',             'tech',      '🎮', 2),
('AI & ML',       'AI & Máy học',    'tech',      '🤖', 3),
('Cybersecurity', 'An ninh mạng',    'tech',      '🔐', 4),
('Data Science',  'Khoa học dữ liệu','tech',      '📊', 5),
-- Arts & Culture
('Music',         'Âm nhạc',         'arts',      '🎵', 10),
('Photography',   'Nhiếp ảnh',       'arts',      '📷', 11),
('Drawing',       'Vẽ',              'arts',      '🎨', 12),
('Reading',       'Đọc sách',        'arts',      '📚', 13),
('Movies',        'Phim ảnh',        'arts',      '🎬', 14),
('Writing',       'Viết lách',       'arts',      '✍️',  15),
-- Sports & Fitness
('Running',       'Chạy bộ',         'sports',    '🏃', 20),
('Gym',           'Gym',             'sports',    '💪', 21),
('Yoga',          'Yoga',            'sports',    '🧘', 22),
('Cycling',       'Đạp xe',          'sports',    '🚴', 23),
('Swimming',      'Bơi lội',         'sports',    '🏊', 24),
('Badminton',     'Cầu lông',        'sports',    '🏸', 25),
('Football',      'Bóng đá',         'sports',    '⚽', 26),
-- Food & Lifestyle
('Cooking',       'Nấu ăn',          'food',      '🍳', 30),
('Coffee',        'Cà phê',          'food',      '☕', 31),
('Travel',        'Du lịch',         'travel',    '✈️',  40),
('Hiking',        'Leo núi',         'travel',    '🥾', 41),
('Camping',       'Cắm trại',        'travel',    '⛺', 42),
-- Lifestyle
('Meditation',    'Thiền định',      'lifestyle', '🧠', 50),
('Volunteering',  'Tình nguyện',     'lifestyle', '🤝', 51),
('Pets',          'Thú cưng',        'lifestyle', '🐾', 52),
('Fashion',       'Thời trang',      'lifestyle', '👗', 53),
('DIY / Crafts',  'Thủ công',        'lifestyle', '🔨', 54);


-- ─── Value Options ────────────────────────────────────────────
INSERT IGNORE INTO value_options (value_key, display_label, display_vi, category) VALUES
('family_first',    'Family First',       'Gia đình là trên hết',    'lifestyle'),
('career_driven',   'Career Driven',      'Tập trung sự nghiệp',     'lifestyle'),
('adventurous',     'Adventurous',        'Thích phiêu lưu',         'lifestyle'),
('homebody',        'Homebody',           'Thích ở nhà',             'lifestyle'),
('social_butterfly','Social Butterfly',   'Thích giao lưu',          'lifestyle'),
('introverted',     'Introverted',        'Hướng nội',               'lifestyle'),
('spiritual',       'Spiritual',          'Tâm linh',                'values'),
('open_minded',     'Open Minded',        'Cởi mở',                  'values'),
('traditional',     'Traditional',        'Truyền thống',            'values'),
('health_conscious','Health Conscious',   'Chú trọng sức khỏe',      'lifestyle'),
('environmentalist','Environmentalist',   'Bảo vệ môi trường',       'values'),
('life_long_learner','Lifelong Learner',  'Học suốt đời',            'values');


-- ─── Deal Breaker Options ─────────────────────────────────────
INSERT IGNORE INTO deal_breaker_options (db_key, display_label, display_vi) VALUES
('smoking',          'Smoking',              'Hút thuốc'),
('heavy_drinking',   'Heavy Drinking',       'Uống rượu nhiều'),
('no_kids_ever',     'Doesn''t Want Kids',   'Không muốn có con'),
('wants_kids_soon',  'Wants Kids Soon',      'Muốn có con sớm'),
('long_distance',    'Long Distance OK',     'OK với xa cách'),
('different_religion','Different Religion',  'Khác tôn giáo'),
('night_owl',        'Night Owl',            'Thức khuya'),
('early_bird',       'Early Bird',           'Dậy sớm'),
('no_pets',          'No Pets',              'Không thích thú cưng'),
('heavy_social_media','Heavy Social Media',  'Dùng MXH nhiều');


-- ─── Icebreaker Questions ────────────────────────────────────
INSERT IGNORE INTO icebreaker_questions (question_text, question_vi, level_min, category) VALUES
('What is your go-to comfort food after a long day?',
 'Món ăn yêu thích của bạn sau một ngày dài là gì?', 1, 'fun'),

('If you could live anywhere in the world for a year, where would it be?',
 'Nếu có thể sống ở bất kỳ đâu trên thế giới trong 1 năm, bạn chọn đâu?', 1, 'goals'),

('What is the best piece of advice you have ever received?',
 'Lời khuyên hay nhất bạn từng nhận được là gì?', 1, 'values'),

('Do you prefer mornings or evenings? Why?',
 'Bạn thích buổi sáng hay buổi tối? Tại sao?', 1, 'personality'),

('What skill would you most like to learn or improve?',
 'Kỹ năng nào bạn muốn học hoặc cải thiện nhất?', 1, 'goals'),

('What is something that always makes you laugh?',
 'Điều gì luôn khiến bạn cười?', 1, 'fun'),

('Describe your ideal weekend.',
 'Mô tả một cuối tuần lý tưởng của bạn.', 1, 'lifestyle'),

('What does friendship mean to you?',
 'Tình bạn có ý nghĩa gì với bạn?', 1, 'values'),

('What are you most proud of in your life so far?',
 'Điều bạn tự hào nhất trong cuộc sống đến nay là gì?', 2, 'values'),

('If you had a superpower, what would it be and why?',
 'Nếu có siêu năng lực, bạn muốn có gì và tại sao?', 2, 'fun'),

('What is one thing most people do not know about you?',
 'Một điều mà hầu hết mọi người không biết về bạn là gì?', 2, 'personality'),

('How do you handle stress or difficult situations?',
 'Bạn xử lý căng thẳng hoặc tình huống khó khăn như thế nào?', 2, 'personality'),

('What is your biggest dream?',
 'Ước mơ lớn nhất của bạn là gì?', 2, 'goals'),

('What values are most important in a relationship for you?',
 'Giá trị nào quan trọng nhất trong mối quan hệ đối với bạn?', 2, 'values');


-- ─── Level Config (ensure present) ──────────────────────────
INSERT IGNORE INTO level_config (level, min_days, label, description, features_json) VALUES
(1,  7,  'First Spark',       'Text chat only, icebreaker questions enabled',
     '{"text_chat":true,"voice_call":false,"icebreakers":true,"voice_note":false}'),
(2, 10,  'Getting Closer',    'Text chat continues; voice note unlocked',
     '{"text_chat":true,"voice_call":false,"icebreakers":true,"voice_note":true}'),
(3, 14,  'Deeper Connection', 'Voice call (masked) unlocked',
     '{"text_chat":true,"voice_call":true,"icebreakers":false,"voice_note":true}'),
(4, 14,  'Serious Territory', 'All features; reveal preview visible but locked',
     '{"text_chat":true,"voice_call":true,"voice_note":true,"reveal_preview":true}'),
(5, NULL,'Reveal & Decide',   'Mutual reveal, schedule date, and commit options unlocked',
     '{"text_chat":true,"voice_call":true,"voice_note":true,"reveal":true,"schedule_date":true,"commit":true}');
