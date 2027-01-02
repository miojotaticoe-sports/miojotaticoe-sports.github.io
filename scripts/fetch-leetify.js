const fs = require('fs');
const path = require('path');
const vm = require('vm');

const API_KEY = process.env.LEETIFY_API_KEY;
const REQUEST_TIMEOUT_MS = 15000;
const MAX_TENTATIVAS = 3;

console.log("=========================================");
console.log("🔍 MIOJO TÁTICO - LEETIFY API SYNC BOT");
console.log("=========================================");

if (!API_KEY || API_KEY.trim() === "") {
  console.error("❌ ERRO CRÍTICO: LEETIFY_API_KEY não foi encontrada nas variáveis de ambiente!");
  console.error("👉 Cadastre a Secret 'LEETIFY_API_KEY' nas configurações do repositório no GitHub.");
  process.exit(1);
}

const repoPath = path.resolve(__dirname, '..');
const dataFilePath = path.join(repoPath, 'data.js');

if (!fs.existsSync(dataFilePath)) {
  console.error("❌ Arquivo data.js não encontrado!");
  process.exit(1);
}

// Carrega siteData de forma isolada (sem eval), com timeout de execução
function carregarSiteData() {
  const dataContent = fs.readFileSync(dataFilePath, 'utf8');
  const sandbox = {};
  vm.runInNewContext(`${dataContent}\n;globalThis.__siteData = siteData;`, sandbox, {
    filename: 'data.js',
    timeout: 1000
  });
  if (!sandbox.__siteData || !Array.isArray(sandbox.__siteData.jogadores)) {
    throw new Error("data.js não expôs siteData.jogadores corretamente");
  }
  return sandbox.__siteData;
}

let siteData;
try {
  siteData = carregarSiteData();
} catch (err) {
  console.error(`❌ Falha ao carregar data.js: ${err.message}`);
  process.exit(1);
}

const jogadores = siteData.jogadores;
const cleanKey = API_KEY.trim();

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getAuthHeaders() {
  return {
    "_leetify_key": cleanKey,
    "Authorization": `Bearer ${cleanKey}`,
    "Accept": "application/json",
    "User-Agent": "MiojoTaticoBot/1.0"
  };
}

// Garante que o mockFile aponte para um .json dentro do repositório
function resolverMockPath(mockFile) {
  const resolvido = path.resolve(repoPath, mockFile);
  if (!resolvido.startsWith(repoPath + path.sep) || path.extname(resolvido).toLowerCase() !== '.json') {
    return null;
  }
  return resolvido;
}

// Requisição com timeout e retry/backoff para 429 e 5xx
async function requisitar(url, headers) {
  let ultimaFalha = null;

  for (let tentativa = 1; tentativa <= MAX_TENTATIVAS; tentativa++) {
    try {
      const res = await fetch(url, {
        headers,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
      });

      if ((res.status === 429 || res.status >= 500) && tentativa < MAX_TENTATIVAS) {
        const espera = 1000 * 2 ** (tentativa - 1);
        console.warn(`   ⚠️ HTTP ${res.status}; nova tentativa em ${espera}ms (${tentativa}/${MAX_TENTATIVAS})...`);
        await sleep(espera);
        continue;
      }

      return res;
    } catch (err) {
      ultimaFalha = err;
      if (tentativa < MAX_TENTATIVAS) {
        const espera = 1000 * 2 ** (tentativa - 1);
        console.warn(`   ⚠️ Falha de rede (${err.message}); nova tentativa em ${espera}ms (${tentativa}/${MAX_TENTATIVAS})...`);
        await sleep(espera);
      }
    }
  }

  throw ultimaFalha || new Error("Falha desconhecida na requisição");
}

// Valida o payload antes de sobrescrever um mock existente
function payloadValido(dados, jogador) {
  if (!dados || typeof dados !== "object" || Array.isArray(dados)) return false;
  if (!Array.isArray(dados.recent_matches)) return false;
  if (!dados.steam64_id && !dados.id) return false;
  if (jogador.steam64_id && dados.steam64_id && String(dados.steam64_id) !== String(jogador.steam64_id)) return false;
  return true;
}

function escreverArquivoAtomico(caminho, conteudo) {
  const tmpPath = `${caminho}.tmp`;
  fs.writeFileSync(tmpPath, conteudo, 'utf8');
  fs.renameSync(tmpPath, caminho);
}

// Retorna "skip" | "ok" | "erro"
async function fetchPlayerProfile(jogador) {
  if (!jogador.mockFile || (!jogador.steam64_id && !jogador.leetifyId)) {
    console.log(`⏩ [PULANDO] ${jogador.nome}: sem ID cadastrado (AFK).`);
    return "skip";
  }

  const mockPath = resolverMockPath(jogador.mockFile);
  if (!mockPath) {
    console.error(`   ❌ [ERRO] ${jogador.nome}: mockFile inválido (${jogador.mockFile}).`);
    return "erro";
  }

  const param = jogador.steam64_id ? `steam64_id=${jogador.steam64_id}` : `id=${jogador.leetifyId}`;
  const targetUrl = `https://api-public.cs-prod.leetify.com/v3/profile?${param}`;
  const headers = getAuthHeaders();

  try {
    console.log(`\n🔄 [PROCESSANDO] ${jogador.nome} (${param})...`);
    console.log(`🌐 Requisitando: ${targetUrl}`);

    const res = await requisitar(targetUrl, headers);
    const bodyText = await res.text();

    console.log(`   ➔ Status HTTP: ${res.status}`);

    if (res.ok) {
      let profileData;
      try {
        profileData = JSON.parse(bodyText);
      } catch (jsonErr) {
        console.error(`   ❌ Resposta não é JSON válido: ${bodyText.slice(0, 150)}`);
        return "erro";
      }

      if (!payloadValido(profileData, jogador)) {
        console.error(`   ❌ Payload inesperado da API; mock de ${jogador.nome} mantido sem alterações.`);
        return "erro";
      }

      escreverArquivoAtomico(mockPath, JSON.stringify(profileData, null, 2));
      console.log(`🎉 [SUCESSO] ${jogador.nome} atualizado em ${jogador.mockFile}`);
      return "ok";
    }

    console.error(`   ❌ Erro HTTP ${res.status}: ${bodyText.slice(0, 200)}`);
  } catch (err) {
    console.error(`   ❌ Falha ao requisitar ${targetUrl}:`, err.message);
  }

  return "erro";
}

async function main() {
  let successCount = 0;
  let skippedCount = 0;
  let failedCount = 0;

  for (const jogador of jogadores) {
    const resultado = await fetchPlayerProfile(jogador);
    if (resultado === "ok") successCount++;
    else if (resultado === "skip") skippedCount++;
    else failedCount++;
  }

  const attempted = successCount + failedCount;

  console.log("\n=========================================");
  console.log(`✨ Sincronização concluída! (${successCount}/${attempted} atualizados, ${skippedCount} ignorados, ${failedCount} falhas)`);
  console.log("=========================================");

  if (attempted > 0 && successCount === 0) {
    console.error("❌ Nenhum jogador foi atualizado com sucesso.");
    process.exitCode = 1;
  } else if (failedCount > 0) {
    console.warn(`⚠️ ${failedCount} jogador(es) falharam, mas os demais foram atualizados.`);
  }
}

main().catch((err) => {
  console.error("❌ Erro inesperado na sincronização:", err);
  process.exitCode = 1;
});
