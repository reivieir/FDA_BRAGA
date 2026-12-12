import { createClient } from "npm:@supabase/supabase-js@2.57.4";

const APP_ORIGIN = "https://fda-braga.vercel.app";
const validOrigin = (origin: string | null) => !origin ||
  origin === APP_ORIGIN ||
  /^https:\/\/fda-braga-[a-z0-9-]+\.vercel\.app$/.test(origin) ||
  /^http:\/\/localhost:\d{2,5}$/.test(origin);
const cors = (origin: string | null) => ({
  "Access-Control-Allow-Origin": origin && validOrigin(origin) ? origin : APP_ORIGIN,
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Vary": "Origin",
  "Cache-Control": "no-store"
});
const jsonify = (body: unknown, status: number, origin: string | null) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(origin), "Content-Type": "application/json; charset=utf-8" } });
const encodeHex = (buf: ArrayBuffer) => Array.from(new Uint8Array(buf), b=>b.toString(16).padStart(2,"0")).join("");
const sha = async(s: string) => encodeHex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
const compare = (a: string, b: string) => {
  if (a.length !== b.length) return false;
  let diff=0;for(let i=0;i<a.length;i++) diff|=a.charCodeAt(i)^b.charCodeAt(i);
  return diff===0;
};
const isUUID = (s: unknown): s is string => typeof s==="string" && /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(s);
const mimeExt: Record<string,string> = {
  "application/pdf":"pdf","image/jpeg":"jpg","image/png":"png",
  "image/webp":"webp","image/heic":"heic","image/heif":"heif"
};
const mimeFromExtension = (name: string) => {
  const ext=name.toLowerCase().split(".").pop();
  const match=Object.entries(mimeExt).find(([,v])=>v===ext);
  return match?.[0] || (ext==="jpeg"?"image/jpeg":"");
};
const fileSignature = (bytes:Uint8Array, mime:string)=>{
  if(mime==="application/pdf") return bytes[0]===37&&bytes[1]===80&&bytes[2]===68&&bytes[3]===70;
  if(mime==="image/jpeg") return bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
  if(mime==="image/png") return bytes.slice(0,4).join(",")==="137,80,78,71";
  if(mime==="image/webp") return new TextDecoder().decode(bytes.slice(0,4))==="RIFF"&&new TextDecoder().decode(bytes.slice(8,12))==="WEBP";
  if(mime==="image/heic"||mime==="image/heif"){
    const brand=new TextDecoder().decode(bytes.slice(4,32)).toLowerCase();
    return brand.includes("ftyp")&&/(heic|heix|hevc|hevx|mif1|msf1)/.test(brand);
  }
  return false;
};
Deno.serve(async (req: Request) => {
 const origin=req.headers.get("origin");
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors(origin)});
 if(!validOrigin(origin))return jsonify({error:"Origem não autorizada"},403,origin);
 if(req.method!=="POST")return jsonify({error:"Método inválido"},405,origin);
 try {
  const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}").default;
  const url=Deno.env.get("SUPABASE_URL");
  if(!key || !url) throw new Error("Servidor não configurado");
  const sb=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const formRequest=(req.headers.get("content-type")||"").includes("multipart/form-data");
  const input:any=formRequest?await req.formData():await req.json();
  const get=(name:string):any=>formRequest?input.get(name):input[name];
  const action=String(get("action")||"");
  const senha=String(get("senha")||"");
  if(!["login","list","upload","open","delete"].includes(action))return jsonify({error:"Ação não permitida"},400,origin);
  if(!senha || senha.length>80)return jsonify({error:"Informe sua senha ADM"},401,origin);

  const remoteIp=(req.headers.get("cf-connecting-ip")||req.headers.get("x-forwarded-for")?.split(",")[0]||"sem-ip").trim();
  const ipHash=await sha(remoteIp+":"+key.slice(0,28));
  const {data:lim}=await sb.from("fda_compras_tentativas").select("falhas,bloqueado_ate").eq("ip_hash",ipHash).maybeSingle();
  if(lim?.bloqueado_ate && new Date(lim.bloqueado_ate).getTime()>Date.now())
   return jsonify({error:"Muitas tentativas de senha. Acesso bloqueado por 15 minutos."},429,origin);

  const {data:admin, error:adminError}=await sb.from("fda_compras_admin").select("salt,hash_senha").eq("id",true).single();
  if(adminError||!admin)throw new Error("Configuração ADM indisponível");
  const valid=compare(await sha(admin.salt+senha),admin.hash_senha);
  if(!valid){
    const failures=(lim?.bloqueado_ate?0:Number(lim?.falhas||0))+1;
    await sb.from("fda_compras_tentativas").upsert({
      ip_hash:ipHash, falhas:failures,
      bloqueado_ate:failures>=5?new Date(Date.now()+15*60*1000).toISOString():null,
      atualizado_em:new Date().toISOString()
    },{onConflict:"ip_hash"});
    return jsonify({error:failures>=5?"Acesso bloqueado por 15 minutos.":"Senha ADM incorreta"},401,origin);
  }
  if(lim?.falhas) await sb.from("fda_compras_tentativas").upsert({
    ip_hash:ipHash,falhas:0,bloqueado_ate:null,atualizado_em:new Date().toISOString()
  },{onConflict:"ip_hash"});
  if(action==="login")return jsonify({ok:true},200,origin);

  if(action==="list"){
   const {data,error}=await sb.from("fda_compras_itens")
     .select("id,tipo,estabelecimento,valor_centavos,data_compra,observacao,nome_arquivo,mime,tamanho_bytes,incluir_total,criado_em")
     .order("data_compra",{ascending:false}).order("criado_em",{ascending:false}).limit(1500);
   if(error)throw error;
   return jsonify({itens:data||[]},200,origin);
  }
  if(action==="upload"){
   if(!formRequest)return jsonify({error:"Envie o arquivo como formulário"},400,origin);
   const file=get("arquivo");
   const tipo=String(get("tipo")||"");
   const estabelecimento=String(get("estabelecimento")||"").trim();
   const dataCompra=String(get("data_compra")||"");
   const observacao=String(get("observacao")||"").trim();
   const centavos=Number(get("valor_centavos"));
   const incluirTotal=String(get("incluir_total")||"true")!=="false";
   if(!(file instanceof File)||!file.size||file.size>10485760)
    return jsonify({error:"Selecione uma imagem ou PDF com até 10 MB"},400,origin);
   const mime=file.type&&mimeExt[file.type]?file.type:mimeFromExtension(file.name);
   if(!mime || !mimeExt[mime])return jsonify({error:"Formato permitido: PDF, JPG, PNG, WEBP ou HEIC"},400,origin);
   if(!["pix","mercado"].includes(tipo)||estabelecimento.length<2||estabelecimento.length>120||
       observacao.length>500||!Number.isSafeInteger(centavos)||centavos<=0||centavos>1000000000||
       !/^\d{4}-\d{2}-\d{2}$/.test(dataCompra)||!Number.isFinite(Date.parse(dataCompra+"T12:00:00Z")))
    return jsonify({error:"Confira tipo, estabelecimento, valor e data da compra"},400,origin);
   const arr=new Uint8Array(await file.arrayBuffer());
   if(!fileSignature(arr,mime))return jsonify({error:"Conteúdo do arquivo não corresponde ao tipo selecionado"},400,origin);
   const caminho=new Date().getFullYear()+"/"+crypto.randomUUID()+"."+mimeExt[mime];
   const {error:upErr}=await sb.storage.from("fda-compras").upload(caminho,arr,{contentType:mime,upsert:false,cacheControl:"0"});
   if(upErr)throw upErr;
   const name=file.name.replace(/[\\/\u0000-\u001f]/g,"_").slice(0,180)||"Comprovante";
   const {error:dbErr}=await sb.from("fda_compras_itens").insert({
     tipo,estabelecimento,valor_centavos:centavos,data_compra:dataCompra,
     observacao,nome_arquivo:name,caminho_arquivo:caminho,mime,tamanho_bytes:file.size,incluir_total:incluirTotal
   });
   if(dbErr){await sb.storage.from("fda-compras").remove([caminho]);throw dbErr;}
   return jsonify({ok:true},200,origin);
  }
  const id=get("id");
  if(!isUUID(id))return jsonify({error:"Documento inválido"},400,origin);
  const {data:item,error:itemErr}=await sb.from("fda_compras_itens").select("id,caminho_arquivo,nome_arquivo").eq("id",id).maybeSingle();
  if(itemErr)throw itemErr;
  if(!item)return jsonify({error:"Comprovante não encontrado"},404,origin);
  if(action==="open"){
   const {data:signed,error}=await sb.storage.from("fda-compras").createSignedUrl(item.caminho_arquivo,60,{download:false});
   if(error)throw error;
   return jsonify({url:signed.signedUrl},200,origin);
  }
  if(action==="delete"){
   const {error:delFile}=await sb.storage.from("fda-compras").remove([item.caminho_arquivo]);
   if(delFile)throw delFile;
   const {error:delDb}=await sb.from("fda_compras_itens").delete().eq("id",id);
   if(delDb)throw delDb;
   return jsonify({ok:true},200,origin);
  }
  return jsonify({error:"Ação não reconhecida"},400,origin);
 } catch(e) {
  return jsonify({error:e instanceof Error?e.message:"Erro ao processar sua solicitação"},500,origin);
 }
});