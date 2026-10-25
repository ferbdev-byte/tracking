const fs=require('fs');const path=require('path');const sharp=require('sharp');
const dir=path.resolve('apps/mobile/assets');
const mark='M32 5C19.3 5 10 14.6 10 27c0 14.2 22 32 22 32s22-17.8 22-32C54 14.6 44.7 5 32 5Zm-7 13h16v5H30v5h9v5h-9v9h-5V18Z';
const svg=(background=false,mono=false)=>`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024"><defs><linearGradient id="orange" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#FFB180"/><stop offset="1" stop-color="#FF7A45"/></linearGradient></defs>${background?'<rect width="1024" height="1024" fill="#0E1119"/>':''}<g transform="translate(176 176) scale(10.5)"><path fill="${mono?'#FFFFFF':'url(#orange)'}" fill-rule="evenodd" d="${mark}"/></g></svg>`;
(async()=>{
 fs.writeFileSync(path.join(dir,'fieldpulse-logo.svg'),svg(true));
 fs.writeFileSync(path.join(dir,'fieldpulse-foreground.svg'),svg());
 for(const [name,source,size] of [['icon.png',svg(true),1024],['android-icon-foreground.png',svg(),1024],['android-icon-monochrome.png',svg(false,true),1024],['splash-icon.png',svg(),1024],['favicon.png',svg(true),64]])await sharp(Buffer.from(source)).resize(size,size).png().toFile(path.join(dir,name));
 await sharp({create:{width:1024,height:1024,channels:3,background:'#0E1119'}}).png().toFile(path.join(dir,'android-icon-background.png'));
 console.log('Generated launcher, adaptive, monochrome, splash and favicon from the same SVG mark.');
})();
