import {defineConfig} from 'vite';
export default defineConfig({publicDir:false,build:{lib:{entry:'src/widget.ts',name:'HostIAWidget',formats:['iife'],fileName:()=> 'widget.js'},outDir:'public',emptyOutDir:false,target:'es2022'}});
