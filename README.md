# ZJH 个人主页

一个简洁的单文件静态网站，GitHub Pages 托管，Supabase 保存公共留言。

## 功能

- **日常动态**：在 `index.html` 顶部的 `POSTS` 数组里添加记录即可。
  - 配图用 `image` 字段；视频用 `video` 字段（二选一，`video` 优先），视频直接内嵌在动态卡片里播放。
  - 示例：

    ```js
    {
      date: "2026-10-01",
      text: "一段日常视频",
      video: "assets/posts/demo.mp4",
      location: "广东"
    }
    ```

- **留言板**：Supabase 表 `guestbook`（字段 `message`, `created_at`）。
- **背景音乐**：页面打开自动循环播放，无可见播放器；浏览器拦截自动播放时，首次点击 / 触摸 / 按键后自动响起。

## 背景音乐

把音频文件放到 `assets` 目录，并把 `index.html` 里的 `BG_MUSIC_URL` 改成实际文件名即可（支持 mp3 / m4a / ogg / wav 等浏览器可播放格式）。默认占位路径：

```js
const BG_MUSIC_URL = "assets/bgm.mp3";
```

音量在同一处 `bgAudio.volume` 调整（0 ~ 1）。

## 媒体上传接口（图片 / 视频通用）

`storageUpload(file, bucket)` 会把文件传到 Supabase Storage 并返回公开访问 URL，再把该 URL 填到日常条目的 `image` / `video` 字段即可。默认桶名在 `MEDIA_BUCKET` 配置；需在 Supabase 建一个公开桶并给 `anon` 角色 `select` / `insert` 权限。

## 说明

- 站点为纯静态单文件，无需构建，推到 GitHub 后开启 GitHub Pages 即可访问。
- 本地打开时若 Supabase 域名无法解析，留言区会显示加载失败提示，不影响页面其他功能；线上环境能访问后端即正常。
