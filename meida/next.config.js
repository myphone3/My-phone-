/** @type {import('next').NextConfig} */
// מזהה הגרסה: האפליקציה משווה אותו לגרסה שבאתר, וטוענת את החדשה לבד
const BUILD = process.env.VERCEL_GIT_COMMIT_SHA || String(Date.now());
module.exports = { reactStrictMode: true, env: { NEXT_PUBLIC_BUILD: BUILD } };
