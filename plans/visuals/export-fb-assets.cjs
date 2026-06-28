const { chromium } = require('playwright');
const path = require('path');

(async () => {
  const browser = await chromium.launch();
  const dir = path.resolve(__dirname);

  // Cover photo: 820×312 (Facebook standard, export 2x = 1640×624 for retina)
  const coverPage = await browser.newPage();
  await coverPage.setViewportSize({ width: 820, height: 312 });
  await coverPage.goto(`file://${dir}/fb-cover-photo.html`);
  await coverPage.screenshot({
    path: `${dir}/fb-cover-photo-820x312.png`,
    clip: { x: 0, y: 0, width: 820, height: 312 },
  });
  console.log('✓ Cover photo exported: fb-cover-photo-820x312.png');

  // Profile picture: 400×400 (Facebook recommended minimum for high quality)
  // Scale up from 180×180 HTML by setting viewport larger and using CSS scale
  const profilePage = await browser.newPage();
  await profilePage.setViewportSize({ width: 400, height: 400 });
  await profilePage.setContent(`<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    width: 400px;
    height: 400px;
    background: transparent;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .avatar {
    width: 400px;
    height: 400px;
    border-radius: 50%;
    background: #6366F1;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  svg { width: 240px; height: 240px; }
</style>
</head>
<body>
  <div class="avatar">
    <svg viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">
      <path d="M5.5 9L9.5 23L14 15L18.5 23L22.5 9" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    </svg>
  </div>
</body>
</html>`);
  await profilePage.screenshot({
    path: `${dir}/fb-profile-picture-400x400.png`,
    clip: { x: 0, y: 0, width: 400, height: 400 },
  });
  console.log('✓ Profile picture exported: fb-profile-picture-400x400.png');

  await browser.close();
})();
