# Next Messenger (NXT MSG)

## Releases

The latest release can be downloaded [here](https://github.com/sifzerda/nx-msg/releases/latest)

## Table of Contents

- [Description](#description)
- [Badges](#badges)
- [Visuals](#visuals)
- [Installation](#installation)
- [Tech](#tech)
- [Support](#support)
- [Contributing](#contributing)
- [Authors and Acknowledgment](#authors-and-acknowledgment)
- [License](#license)
- [Project Status](#project-status)
- [Tasks](#tasks) 

## Description

Basic social messaging app tested with dummy accounts. 

### Features:

1.1 Essential

- Sign up, log in/out, 
- Add contacts and keep a contact list
- Send and receive messages
- Create a group chat
- Web push notifications
- Block users

1.2 Extras:

- Read receipts
- Attach files, docs, images
- Quote messages
- 'is typing' indicator
- GIFs and emojis
- message dating
- conversation search 
- YouTube-specific metadata provider

- posted URL previews	
- Block/unblock users
- ~~Contact requests~~
- ~~Invisible mode~~	
- Group@mentions
- Individual group read receipts
- themes
- Notification sounds
- Progressive Web App
- Password recovery

1.3 Security:

- Image signature integration
- SSRF and restricted IP verification
- Malicious redirect tests
- Shared request deadline
- Sensitive URL filtering
- Authentication and membership verification
- Database permissions and RLS verification
- Final automated tests
- Normal preview and cache verification

## Badges

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT) 

![JavaScript](https://img.shields.io/badge/javascript-%23323330.svg?style=for-the-badge&logo=javascript&logoColor=%23F7DF1E) ![GitHub](https://img.shields.io/badge/github-%23121011.svg?style=for-the-badge&logo=github&logoColor=white) ![HTML5](https://img.shields.io/badge/html5-%23E34F26.svg?style=for-the-badge&logo=html5&logoColor=white) ![TailwindCSS](https://img.shields.io/badge/tailwindcss-%2338B2AC.svg?style=for-the-badge&logo=tailwind-css&logoColor=white) ![ESLint](https://img.shields.io/badge/ESLint-4B3263?style=for-the-badge&logo=eslint&logoColor=white) ![React](https://img.shields.io/badge/react-%2320232a.svg?style=for-the-badge&logo=react&logoColor=%2361DAFB) ![Vite](https://img.shields.io/badge/vite-%23646CFF.svg?style=for-the-badge&logo=vite&logoColor=white) ![React Router](https://img.shields.io/badge/React%20Router-CA4245?style=for-the-badge&logo=react-router&logoColor=white) ![Node.js](https://img.shields.io/badge/node.js-6DA55F?style=for-the-badge&logo=node.js&logoColor=white) ![Vercel](https://img.shields.io/badge/vercel-%23000000.svg?style=for-the-badge&logo=vercel&logoColor=white) ![Supabase](https://img.shields.io/badge/Supabase-%233ECF8E.svg?style=for-the-badge&logo=supabase&logoColor=white) 
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1.svg?style=for-the-badge&logo=PostgreSQL&logoColor=white) ![GIPHY](https://img.shields.io/badge/GIPHY-FF6666.svg?style=for-the-badge&logo=GIPHY&logoColor=white) ![cheerio](https://img.shields.io/badge/cheerio-%23FF69B4.svg?style=for-the-badge&logo=cheerio&logoColor=white) ![ipaddr.js](https://img.shields.io/badge/ipaddr.js-%23000000.svg?style=for-the-badge&logo=ipaddr.js&logoColor=white) ![undici](https://img.shields.io/badge/undici-%23000000.svg?style=for-the-badge&logo=undici&logoColor=white) ![Sharp](https://img.shields.io/badge/sharp-99CC00.svg?style=for-the-badge&logo=sharp&logoColor=white) ![PWA](https://img.shields.io/badge/PWA-5A0FC8?style=for-the-badge&logo=pwa&logoColor=white) ![Tauri](https://img.shields.io/badge/Tauri-24C8DB?style=for-the-badge&logo=tauri&logoColor=white) ![Rust](https://img.shields.io/badge/Rust-000000?style=for-the-badge&logo=rust&logoColor=white) ![Windows](https://img.shields.io/badge/Windows-0078D4?style=for-the-badge&logo=windows&logoColor=white)
![Jest](https://img.shields.io/badge/jest-%23C21325.svg?style=for-the-badge&logo=jest&logoColor=white) ![Knip](https://img.shields.io/badge/knip-%23000000.svg?style=for-the-badge&logo=knip&logoColor=white)

## Visuals

This app has been deployed to Vercel. Visit the site: [Next Messenger](https://nx-msg.vercel.app/)

![pic1](https://github.com/user-attachments/assets/1483cfb3-59b2-48f7-9122-a1ca7b2b8302)
![pic2](https://github.com/user-attachments/assets/14dab5af-07b0-4751-8c40-83cdcea30e96)
![pic4](https://github.com/user-attachments/assets/382c41f6-638b-4903-99b3-d20015619908)

## Installation

```bash
npm install
```

## Tech

- [Next.js](https://nextjs.org/)
- [React](https://react.dev/)
- [Supabase](https://supabase.com/)
- [PostgreSQL](https://www.postgresql.org/)
- [Zustand](https://github.com/pmndrs/zustand)
- [Tailwind CSS](https://tailwindcss.com/)
- [Vercel](https://vercel.com/)
- [Web Push](https://www.npmjs.com/package/web-push)
- [GIPHY API](https://developers.giphy.com/)
- [Cheerio](https://www.npmjs.com/package/cheerio)
- [ipaddr.js](https://www.npmjs.com/package/ipaddr.js)
- [Undici](https://www.npmjs.com/package/undici)
- [Sharp](https://www.npmjs.com/package/sharp)
- [Jest](https://jestjs.io/)
- [Knip](https://knip.dev/)

### Desktop Application

- [Tauri](https://tauri.app/)
- [Rust](https://www.rust-lang.org/)
- [Cargo](https://doc.rust-lang.org/cargo/)
- [WebView2](https://developer.microsoft.com/en-us/microsoft-edge/webview2/)
- [NSIS](https://nsis.sourceforge.io/)
- [WiX Toolset](https://wixtoolset.org/)

### Progressive Web Application

- [PWA](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps)
- [Service Worker](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API)
- [Web App Manifest](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest)
- [Web Push API](https://developer.mozilla.org/en-US/docs/Web/API/Push_API)

## Support

For support, users can contact me through my portfolio contact form: [here](https://next-portfolio-sifzerdas-projects.vercel.app/contact)

## Contributing

Any contributions you make are greatly appreciated.

If you have a suggestion that would make this better, please fork the repo and create a pull request. You can also simply open an issue with the tag "enhancement". 
1.	Fork the Project
2.	Create your Feature Branch (git checkout -b feature/NewFeature)
3.	Commit your Changes (git commit -m 'Add some NewFeature')
4.	Push to the Branch (git push origin feature/NewFeature)
5.	Open a Pull Request

## Authors and Acknowledgment

The author acknowledges and credits those who have contributed to this project.

## License

Distributed under the MIT License. See LICENSE.txt for more information.

## Project Status

This project is complete. 

## Dev

### Testing

```bash
# run one test
npx jest MessageReactions.test --runInBand

# run multiple tests
npx jest MessageBubble.test MessageReactions.test MessageReply.test --runInBand

# run all tests
npx jest --runInBand
```