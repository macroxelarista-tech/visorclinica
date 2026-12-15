const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {spawn}=require('node:child_process');
const root=path.resolve(__dirname,'docs'), port=8765, host='127.0.0.1';
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.ico':'image/x-icon','.json':'application/json'};
const server=http.createServer((req,res)=>{
 if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405);return res.end();}
 if(req.headers.host!==`${host}:${port}`){res.writeHead(403);return res.end('Host no permitido');}
 let file;try{const u=new URL(req.url,`http://${host}:${port}`);if(u.pathname==='/autorizar-espejo'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src https://identitytoolkit.googleapis.com https://*.firebaseio.com https://*.firebasedatabase.app; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"});return fs.createReadStream(path.join(__dirname,'autorizar-espejo.html')).pipe(res);}const rel=decodeURIComponent(u.pathname);file=path.resolve(root,'.'+(rel==='/'?'/index.html':rel));}catch(e){res.writeHead(400);return res.end();}
 if(!file.startsWith(root+path.sep)){res.writeHead(403);return res.end();}
 fs.stat(file,(err,st)=>{if(err||!st.isFile()){res.writeHead(404);return res.end('No encontrado');}res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Content-Length':st.size,'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'});if(req.method==='HEAD')return res.end();fs.createReadStream(file).on('error',()=>res.destroy()).pipe(res);});
});
server.on('error',e=>{console.error('No se pudo iniciar el servidor:',e.message);process.exitCode=1;});
server.listen(port,host,()=>{const url=`http://${host}:${port}/`;console.log('MACROXEL HPS v1.0.2 - '+url+'\nMantén esta ventana abierta. Usa siempre esta misma dirección para conservar tus datos.');if(process.platform==='win32'&&!process.argv.includes('--no-open'))spawn('cmd.exe',['/d','/c','start','',url],{stdio:'ignore',windowsHide:true}).unref();});
