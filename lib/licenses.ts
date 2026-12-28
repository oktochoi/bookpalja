/** What others made and this service uses. tests/site.test.ts compares it with the files and packages. */
const commons = (file: string) => `https://commons.wikimedia.org/wiki/File:${file}`;

/** The license of each was read on its page on 2026-12-28. Files are in assets/landing/photos. */
export const PHOTOS = [
  { file: "dune.jpg", title: "Wasting The Day Away", by: "Nick Abrams", href: commons("Wasting_The_Day_Away_(Unsplash).jpg") },
  { file: "brunch.jpg", title: "Brunching with Friends", by: "Ali Inay", href: commons("Brunching_with_Friends_(Unsplash).jpg") },
  { file: "car.jpg", title: "Best friends", by: "adrian", href: commons("Best_friends_(Unsplash).jpg") },
  { file: "shore.jpg", title: "Friends on a quiet beach", by: "Richard Nolan", href: commons("Friends_on_a_quiet_beach_(Unsplash).jpg") },
  { file: "coast.jpg", title: "Crashing Waves", by: "Nadine Shaabana", href: commons("Crashing_Waves_(Unsplash).jpg") },
  { file: "watermelon.jpg", title: "Beach Picnic", by: "Scott Webb", href: commons("Beach_Picnic_(Unsplash).jpg") },
  { file: "sunset.jpg", title: "Sunset Picnic", by: "Arthur Poulin", href: commons("Sunset_Picnic_(Unsplash).jpg") },
  { file: "hiker.jpg", title: "Sunrise hiking views", by: "Aneta Ivanova", href: commons("Sunrise_hiking_views_(Unsplash).jpg") },
  { file: "chairs.jpg", title: "Lawn chairs", by: "Kate Tandy", href: commons("Lawn_chairs_(Unsplash).jpg") },
  { file: "latte.jpg", title: "Moon coffee", by: "Lizzie", href: commons("Moon_coffee_(Unsplash).jpg") },
  { file: "sparkler.jpg", title: "Sparkler@TraphillNC", by: "Kelley Bozarth", href: commons("Sparkler@TraphillNC.jpg") },
  { file: "tent.jpg", title: "Camping in the mountains", by: "Christopher Jolly", href: commons("Camping_in_the_mountains_(Unsplash).jpg") },
  { file: "campfire.jpg", title: "Campfire Cooking", by: "Evan Kirby", href: commons("Campfire_Cooking_(Unsplash).jpg") },
  { file: "picnic.jpg", title: "Picnic", by: "Daiga Ellaby", href: commons("Picnic_(Unsplash).jpg") },
  { file: "snapshot.jpg", title: "Smartphone photographer", by: "James Sutton", href: commons("Smartphone_photographer_(Unsplash).jpg") },
];

/** All under the SIL Open Font License 1.1. `notice` is the first line of the license that came with it, in assets/fonts/`from`. */
export const FONTS = [
  { name: "카페24 써라운드", use: "큰 제목", from: "cafe24-ssurround-2.0/OFL.txt", notice: "Copyright (c) Cafe24 Corp. (https://fonts.cafe24.com), with Reserved Font Name Cafe24 Ssurround." },
  { name: "Wanted Sans", use: "화면 글자", from: "wanted-sans-1.0.3/OFL.txt", notice: "Copyright 2024 The Wanted Sans Project Authors (https://github.com/wanteddev/wanted-sans)" },
  { name: "Pretendard", use: "책", from: "pretendard-1.3.9/LICENSE.txt", notice: "Copyright (c) 2021, Kil Hyung-jin (https://github.com/orioncactus/pretendard)," },
  { name: "고운돋움", use: "책", from: "google-fonts-d50d12f/gowundodum/OFL.txt", notice: "Copyright 2021 The Gowun Dodum Project Authors (https://github.com/yangheeryu/Gowun-Dodum)" },
  { name: "고운바탕", use: "책", from: "google-fonts-d50d12f/gowunbatang/OFL.txt", notice: "Copyright 2021 The Gowun Batang Project Authors (https://github.com/yangheeryu/Gowun-Batang)" },
  { name: "나눔명조", use: "책", from: "google-fonts-d50d12f/nanummyeongjo/OFL.txt", notice: "Copyright (c) 2010, NHN Corporation (http://www.nhncorp.com)," },
  { name: "나눔손글씨 펜", use: "책", from: "google-fonts-d50d12f/nanumpenscript/OFL.txt", notice: "Copyright (c) 2010, NHN Corporation (http://www.nhncorp.com)," },
  { name: "개구", use: "책", from: "google-fonts-d50d12f/gaegu/OFL.txt", notice: "Copyright 2018 The Gaegu Project Authors" },
  { name: "동해독도", use: "책", from: "google-fonts-d50d12f/eastseadokdo/OFL.txt", notice: "Copyright (c) YoonDesign Inc. All Rights Reserved." },
  { name: "주아", use: "책", from: "google-fonts-d50d12f/jua/OFL.txt", notice: "Copyright 2018 The Jua Project Authors" },
  { name: "도현", use: "책", from: "google-fonts-d50d12f/dohyeon/OFL.txt", notice: "Copyright 2018 The Do Hyeon Project Authors" },
  { name: "송명", use: "책", from: "google-fonts-d50d12f/songmyung/OFL.txt", notice: "Copyright 2018 The SongMyung Project Authors" },
];

/** Packages the running service imports, with the license each one states. */
export const PACKAGES: { name: string; license: string; note?: string }[] = [
  { name: "lucide-react", license: "ISC", note: "아이콘. 일부는 Feather(MIT)" },
  { name: "next", license: "MIT" },
  { name: "react", license: "MIT" },
  { name: "react-dom", license: "MIT" },
  { name: "@radix-ui/react-dropdown-menu", license: "MIT" },
  { name: "@radix-ui/react-slot", license: "MIT" },
  { name: "@supabase/ssr", license: "MIT" },
  { name: "@supabase/supabase-js", license: "MIT" },
  { name: "@vercel/analytics", license: "MIT" },
  { name: "@vercel/speed-insights", license: "Apache-2.0" },
  { name: "class-variance-authority", license: "Apache-2.0" },
  { name: "clsx", license: "MIT" },
  { name: "pdfkit", license: "MIT" },
  { name: "perfect-freehand", license: "MIT" },
  { name: "sharp", license: "Apache-2.0" },
  { name: "tailwind-merge", license: "MIT" },
  { name: "zod", license: "MIT" },
];
