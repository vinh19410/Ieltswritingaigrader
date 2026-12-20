-- Idempotent local D1 seed for @writebuddy/api-worker (safe to run repeatedly).
-- All timestamps use strict 24-character UTC ISO-8601 format ending in 'Z'.

-- 1. Throttle configuration
INSERT OR IGNORE INTO throttle_config (plan, daily_soft_cap, enabled, updated_at)
VALUES ('premium', 20, 1, '2026-12-20T00:00:00.000Z');

-- 2. Published Writing Questions (2 Task 1 with valid visual_inventory_json + 2 Task 2)
INSERT OR IGNORE INTO writing_questions (
  id,
  content_hash,
  task,
  type,
  status,
  title,
  prompt_text,
  source_url,
  source_image_url,
  tags_json,
  visual_inventory_json,
  meta_json,
  created_at,
  updated_at
) VALUES
(
  '690000000000000000000001',
  'seed_local_hash_task1_line_graph_01',
  'task1',
  'line graph',
  'published',
  'Renewable Electricity Generation in Four Countries (2000-2020)',
  'The line graph below shows the percentage of electricity generated from renewable energy sources in four countries between 2000 and 2020. Summarise the information by selecting and reporting the main features, and make comparisons where relevant.',
  'https://cms.youpass.vn/questions/local-seed-line-graph-01',
  'https://cms.youpass.vn/assets/local-seed-line-graph-01.png',
  '["energy","environment","line graph"]',
  '{"visualType":"changes-over-time","features":[{"label":"Denmark renewable share","timePoint":"2000-2020","change":"appear"},{"label":"Germany solar and wind share","timePoint":"2000-2020","change":"convert"},{"label":"Spain hydro and wind output","timePoint":"2000-2020","change":"unchanged"},{"label":"Italy renewable electricity trend","timePoint":"2000-2020","change":"appear"}],"notes":"All four countries expanded renewable electricity shares over the period, with Denmark leading throughout.","imageContentHash":"sha256-seed-local-line-graph-01-a1b2c3d4e5f6","imageUrl":"https://cms.youpass.vn/assets/local-seed-line-graph-01.png","generatedAt":"2026-12-20T00:00:00.000Z","version":"2026-08-18-v1"}',
  '{"source":"local-seed","sourceImageUrl":"https://cms.youpass.vn/assets/local-seed-line-graph-01.png"}',
  '2026-12-20T00:00:00.000Z',
  '2026-12-20T00:00:00.000Z'
),
(
  '690000000000000000000002',
  'seed_local_hash_task1_bar_chart_02',
  'task1',
  'bar chart',
  'published',
  'Household Weekly Spending Across Five Categories (2022)',
  'The bar chart illustrates the average weekly household expenditure across five spending categories in three European countries in 2022. Summarise the information by selecting and reporting the main features, and make comparisons where relevant.',
  'https://cms.youpass.vn/questions/local-seed-bar-chart-02',
  'https://cms.youpass.vn/assets/local-seed-bar-chart-02.png',
  '["economy","housing","bar chart"]',
  '{"visualType":"no-change","features":[{"label":"Housing and utilities bar","position":"left","change":"unchanged"},{"label":"Food and groceries bar","position":"center-left","change":"unchanged"},{"label":"Transport and commuting bar","position":"center","change":"unchanged"},{"label":"Leisure and culture bar","position":"right","change":"unchanged"}],"notes":"Housing accounted for the largest share of weekly spending across all three nations, while leisure ranked lowest.","imageContentHash":"sha256-seed-local-bar-chart-02-f6e5d4c3b2a1","imageUrl":"https://cms.youpass.vn/assets/local-seed-bar-chart-02.png","generatedAt":"2026-12-20T00:00:00.000Z","version":"2026-08-18-v1"}',
  '{"source":"local-seed","sourceImageUrl":"https://cms.youpass.vn/assets/local-seed-bar-chart-02.png"}',
  '2026-12-20T00:00:00.000Z',
  '2026-12-20T00:00:00.000Z'
),
(
  '690000000000000000000003',
  'seed_local_hash_task2_opinion_03',
  'task2',
  'agree or disagree',
  'published',
  'Public Transport Investment vs Road Expansion',
  'Some people believe that governments should invest more money in improving public transportation rather than building new roads. To what extent do you agree or disagree?',
  NULL,
  NULL,
  '["transport","government","agree or disagree"]',
  NULL,
  '{"source":"local-seed"}',
  '2026-12-20T00:00:00.000Z',
  '2026-12-20T00:00:00.000Z'
),
(
  '690000000000000000000004',
  'seed_local_hash_task2_discussion_04',
  'task2',
  'discussion',
  'published',
  'Remote Work and Urban Communities',
  'Some people think that the rise of remote working benefits both employees and society, while others argue that it weakens workplace collaboration and local communities. Discuss both views and give your own opinion.',
  NULL,
  NULL,
  '["work","society","discussion"]',
  NULL,
  '{"source":"local-seed"}',
  '2026-12-20T00:00:00.000Z',
  '2026-12-20T00:00:00.000Z'
);

-- 3. Vocabulary Cache (5 en-vi entries matching vocabularyResultSchema)
INSERT OR IGNORE INTO vocabulary_cache (word, direction, payload_json, updated_at) VALUES
(
  'mitigate',
  'en-vi',
  '{"word":"mitigate","direction":"en-vi","definition":"làm giảm nhẹ, giảm thiểu mức độ nghiêm trọng của tác hại hoặc rủi ro","phonetic":"/ˈmɪt.ɪ.ɡeɪt/","partOfSpeech":"verb","examples":["Expanding public transit can help mitigate urban traffic congestion.","Targeted subsidies mitigate the financial burden on low-income households."],"collocations":["mitigate the impact of","mitigate climate risks","mitigate adverse effects"],"bandLevel":"Band 7.5+","writingTips":"Dùng trong Task 2 khi bàn về giải pháp cho vấn đề môi trường, kinh tế hoặc xã hội thay cho ''reduce''.","commonMistakes":"Tránh viết ''mitigate against'' khi muốn nói giảm thiểu trực tiếp một vấn đề; dùng ngoại động từ trực tiếp ''mitigate + noun''.","synonyms":["alleviate","lessen","curb"]}',
  '2026-12-20T00:00:00.000Z'
),
(
  'ubiquitous',
  'en-vi',
  '{"word":"ubiquitous","direction":"en-vi","definition":"có mặt ở khắp mọi nơi, phổ biến rộng rãi","phonetic":"/juːˈbɪk.wɪ.təs/","partOfSpeech":"adjective","examples":["Smartphones have become ubiquitous in modern classrooms and workplaces.","Surveillance cameras are increasingly ubiquitous in major metropolitan areas."],"collocations":["become ubiquitous","ubiquitous presence","ubiquitous technology"],"bandLevel":"Band 8.0","writingTips":"Rất hiệu quả khi mở bài hoặc nêu bối cảnh công nghệ trong Task 2 thay cho ''very common'' hoặc ''everywhere''.","commonMistakes":"Không dùng với trạng từ mức độ như ''very ubiquitous'' vì bản thân từ đã mang nghĩa tuyệt đối.","synonyms":["omnipresent","pervasive","widespread"]}',
  '2026-12-20T00:00:00.000Z'
),
(
  'exacerbate',
  'en-vi',
  '{"word":"exacerbate","direction":"en-vi","definition":"làm trầm trọng thêm một vấn đề, tình huống hoặc cảm xúc tiêu cực","phonetic":"/ɪɡˈzæs.ə.beɪt/","partOfSpeech":"verb","examples":["Unregulated urban sprawl can exacerbate air pollution and commute times.","Rising housing costs have exacerbated income inequality in capital cities."],"collocations":["exacerbate the problem","exacerbate existing inequalities","exacerbate tensions"],"bandLevel":"Band 7.5+","writingTips":"Dùng khi phân tích nguyên nhân - hệ quả trong bài Causes/Solutions hoặc Discussion thay cho ''make worse''.","commonMistakes":"Chỉ dùng cho đối tượng mang nghĩa tiêu cực; không dùng ''exacerbate a positive trend''.","synonyms":["aggravate","worsen","intensify"]}',
  '2026-12-20T00:00:00.000Z'
),
(
  'sustainable',
  'en-vi',
  '{"word":"sustainable","direction":"en-vi","definition":"bền vững, có thể duy trì lâu dài mà không làm cạn kiệt tài nguyên","phonetic":"/səˈsteɪ.nə.bəl/","partOfSpeech":"adjective","examples":["Governments must prioritize sustainable energy policies to cut emissions.","A sustainable work-life balance improves long-term employee productivity."],"collocations":["sustainable development","economically sustainable","sustainable practices"],"bandLevel":"Band 7.0+","writingTips":"Phù hợp với cả chủ đề môi trường lẫn kinh tế/chính sách công khi đánh giá giải pháp dài hạn.","commonMistakes":"Đừng nhầm với ''renewable''; năng lượng tái tạo là ''renewable energy'', còn mô hình phát triển lâu dài là ''sustainable''.","synonyms":["viable","long-term","eco-friendly"]}',
  '2026-12-20T00:00:00.000Z'
),
(
  'fluctuate',
  'en-vi',
  '{"word":"fluctuate","direction":"en-vi","definition":"dao động, tăng giảm thất thường theo thời gian","phonetic":"/ˈflʌk.tʃu.eɪt/","partOfSpeech":"verb","examples":["Oil prices fluctuated sharply between 2010 and 2020 before stabilizing.","Monthly tourist arrivals tend to fluctuate according to seasonal weather."],"collocations":["fluctuate wildly","fluctuate around","experience sharp fluctuations"],"bandLevel":"Band 7.0+","writingTips":"Từ khóa chuẩn cho IELTS Writing Task 1 (biểu đồ đường) khi số liệu lên xuống liên tục thay vì tăng/giảm một chiều.","commonMistakes":"Là nội động từ nên không dùng dạng bị động ''was fluctuated''; hãy viết ''fluctuated''.","synonyms":["vary","oscillate","shift"]}',
  '2026-12-20T00:00:00.000Z'
);
