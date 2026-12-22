// Junta todo en un solo index.html que anda sin internet: node build.mjs
import {build} from 'esbuild';import fs from 'fs';
const r=await build({entryPoints:['src/main.js'],bundle:true,minify:true,write:false,format:'iife',target:'es2021',legalComments:'none'});
const js=r.outputFiles[0].text.replace(/<\/script/gi,'<\\/script');
fs.writeFileSync('index.html',fs.readFileSync('src/page.html','utf8').replace('/*BUNDLE*/',()=>js));
console.log('index.html',fs.statSync('index.html').size);
