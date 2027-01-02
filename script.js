const mockCache = {};
const allTeamMatchesMap = new Map();
const MIN_TEAM_PLAYERS = 1; // Mínimo de Miojos na mesma partida para considerá-la uma partida do time (1 = vale até partida solo)

let ultimoFocoModal = null;

// ===== Helpers =====
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[ch]));
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function toNumberOrNull(value) {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function formatarNomeMapa(mapName) {
  const clean = String(mapName || "de_unknown").replace("de_", "").replace("cs_", "");
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

function toggleMenu() {
  const menu = document.getElementById("menu");
  const btn = document.querySelector(".menu-btn");
  if (!menu) return;
  const aberto = menu.classList.toggle("show");
  if (btn) btn.setAttribute("aria-expanded", String(aberto));
}

// Fechar menu mobile ao clicar em um item
function setupMobileMenuAutoClose() {
  const menuLinks = document.querySelectorAll(".menu a");
  const menu = document.getElementById("menu");
  const btn = document.querySelector(".menu-btn");
  menuLinks.forEach(link => {
    link.addEventListener("click", () => {
      if (menu && menu.classList.contains("show")) {
        menu.classList.remove("show");
        if (btn) btn.setAttribute("aria-expanded", "false");
      }
    });
  });

  // Fechar menu mobile ao clicar fora dele
  document.addEventListener("click", (event) => {
    if (!menu || !menu.classList.contains("show")) return;
    if (menu.contains(event.target) || (btn && btn.contains(event.target))) return;
    menu.classList.remove("show");
    if (btn) btn.setAttribute("aria-expanded", "false");
  });
}

// Scrollspy para destacar o link ativo do menu
function setupScrollspy() {
  const sections = document.querySelectorAll("main[id], section[id]");
  const navLinks = document.querySelectorAll(".menu a");

  const observerOptions = {
    root: null,
    rootMargin: "-20% 0px -60% 0px",
    threshold: 0
  };

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        const id = entry.target.getAttribute("id");
        navLinks.forEach(link => {
          if (link.getAttribute("href") === `#${id}`) {
            link.classList.add("active");
          } else {
            link.classList.remove("active");
          }
        });
      }
    });
  }, observerOptions);

  sections.forEach(section => observer.observe(section));
}

// Helper de formatação de data (ex: 20/06/2026)
function formatarData(dateStr) {
  if (!dateStr) return "";
  const opcoes = { day: "2-digit", month: "2-digit", year: "numeric" };

  // Datas sem hora (YYYY-MM-DD) são interpretadas como locais para não sofrer deslocamento de fuso
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const [ano, mes, dia] = dateStr.split("-").map(Number);
    const dLocal = new Date(ano, mes - 1, dia);
    return isNaN(dLocal.getTime()) ? dateStr : dLocal.toLocaleDateString("pt-BR", opcoes);
  }

  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("pt-BR", opcoes);
}

// Preencher dados da última vitória
function preencherVitoria() {
  if (!siteData || !siteData.ultimaVitoria) return;
  const timeCasa = document.getElementById("timeCasa");
  const placar = document.getElementById("placar");
  const dataVitoria = document.getElementById("dataVitoria");
  const timeFora = document.getElementById("timeFora");
  const mvp = document.getElementById("mvp");

  if (timeCasa) {
    if (siteData.ultimaVitoria.logoCasa) {
      timeCasa.innerHTML = `<img src="${escapeHtml(siteData.ultimaVitoria.logoCasa)}" alt="${escapeHtml(siteData.ultimaVitoria.timeCasa)}" class="team-logo-img" title="${escapeHtml(siteData.ultimaVitoria.timeCasa)}" />`;
    } else {
      timeCasa.innerText = siteData.ultimaVitoria.timeCasa;
    }
  }

  if (placar) placar.innerText = siteData.ultimaVitoria.placar;

  if (dataVitoria) {
    const dtFormatada = formatarData(siteData.ultimaVitoria.data);
    const mapaName = (siteData.ultimaVitoria.mapa || "").replace("de_", "").toUpperCase();
    dataVitoria.innerHTML = `📅 ${escapeHtml(dtFormatada)} ${mapaName ? '| ' + escapeHtml(mapaName) : ''}`;
  }

  if (timeFora) {
    if (siteData.ultimaVitoria.logoFora) {
      timeFora.innerHTML = `<img src="${escapeHtml(siteData.ultimaVitoria.logoFora)}" alt="${escapeHtml(siteData.ultimaVitoria.timeFora)}" class="team-logo-img" title="${escapeHtml(siteData.ultimaVitoria.timeFora)}" />`;
    } else {
      timeFora.innerText = siteData.ultimaVitoria.timeFora;
    }
  }

  if (mvp) mvp.innerText = "MVP: " + siteData.ultimaVitoria.mvp;
}

// Preencher dados de partidas (próxima partida e fallback estático)
function preencherPartidas() {
  if (!siteData || !siteData.partidas) return;

  if (siteData.partidas.proxima) {
    const proxAdv = document.getElementById("proxAdversario");
    const proxData = document.getElementById("proxData");
    const proxMapa = document.getElementById("proxMapa");

    if (proxAdv) proxAdv.innerText = siteData.partidas.proxima.adversario;
    if (proxData) proxData.innerText = siteData.partidas.proxima.data;
    if (proxMapa) proxMapa.innerText = siteData.partidas.proxima.mapa;
  }
}

// Registrar partidas dos mocks (sem renderizar; a renderização acontece uma única vez ao final)
function registrarPartidasDoJogador(jogador, mockData) {
  if (!mockData || !Array.isArray(mockData.recent_matches)) return;

  mockData.recent_matches.forEach(m => {
    if (!m.id) return;
    if (!allTeamMatchesMap.has(m.id)) {
      allTeamMatchesMap.set(m.id, {
        id: m.id,
        finished_at: m.finished_at,
        outcome: m.outcome,
        map_name: m.map_name,
        score: m.score,
        data_source: m.data_source || "",
        players: [{ nome: jogador.nome, foto: jogador.foto }]
      });
    } else {
      const match = allTeamMatchesMap.get(m.id);
      if (!match.players.some(p => p.nome === jogador.nome)) {
        match.players.push({ nome: jogador.nome, foto: jogador.foto });
      }
    }
  });
}

// Retorna as partidas disputadas por pelo menos MIN_TEAM_PLAYERS Miojos, mais recentes primeiro
function partidasDoTime() {
  return Array.from(allTeamMatchesMap.values())
    .filter(m => m.players.length >= MIN_TEAM_PLAYERS)
    .sort((a, b) => new Date(b.finished_at || 0) - new Date(a.finished_at || 0));
}

function rotuloResultado(outcome) {
  if (outcome === "win") return "Vitória";
  if (outcome === "loss") return "Derrota";
  return "Empate";
}

function renderizarHistoricoEquipe() {
  const historicoDiv = document.getElementById("historicoPartidas");
  if (!historicoDiv) return;

  const partidasTime = partidasDoTime();
  historicoDiv.innerHTML = "";

  // Fallback estático quando ainda não há partidas do time nos dados do Leetify
  if (partidasTime.length === 0) {
    const fallback = siteData?.partidas?.historico || [];
    fallback.forEach(p => {
      const div = document.createElement("div");
      div.className = "match-item";
      div.innerHTML = `
        <strong>${escapeHtml(p.resultado)}</strong> — ${escapeHtml(p.placar)}<br>
        <small>🎮 ${escapeHtml(p.mapa)} | Adversário: ${escapeHtml(p.adversario)} | MVP: ${escapeHtml(p.mvp)}</small>
      `;
      historicoDiv.appendChild(div);
    });
    return;
  }

  partidasTime.slice(0, 3).forEach(m => {
    const resultado = rotuloResultado(m.outcome);
    const placar = Array.isArray(m.score) ? `${m.score[0]} - ${m.score[1]}` : "N/A";
    const mapaFormatted = formatarNomeMapa(m.map_name);
    const dtFormatada = formatarData(m.finished_at);

    const lineupBadges = m.players.map(p => `
      <span class="lineup-player" title="${escapeHtml(p.nome)}">
        <img src="${escapeHtml(p.foto)}" alt="${escapeHtml(p.nome)}" class="lineup-avatar" />
        <span>${escapeHtml(p.nome)}</span>
      </span>
    `).join("");

    const div = document.createElement("div");
    div.className = "match-item";
    div.innerHTML = `
      <strong>${resultado}</strong> — ${escapeHtml(placar)}<br>
      <small>📅 ${escapeHtml(dtFormatada)} | Mapa: ${escapeHtml(mapaFormatted)}</small>
      <div class="match-lineup">
        <span class="lineup-label">👥 Miojos em campo:</span>
        ${lineupBadges}
      </div>
    `;
    historicoDiv.appendChild(div);
  });
}

// Atualiza a seção 'Última Vitória' se houver uma vitória do time mais recente nos dados do Leetify
function atualizarUltimaVitoriaDinamica() {
  const ultimaVitDinamica = partidasDoTime().find(m => m.outcome === "win");
  if (!ultimaVitDinamica) return;

  const dataDinamica = new Date(ultimaVitDinamica.finished_at || 0);
  const dataEstatica = siteData?.ultimaVitoria?.data ? new Date(siteData.ultimaVitoria.data) : new Date(0);
  if (dataDinamica < dataEstatica) return;

  const timeCasa = document.getElementById("timeCasa");
  const placar = document.getElementById("placar");
  const dataVitoria = document.getElementById("dataVitoria");
  const timeFora = document.getElementById("timeFora");
  const mvp = document.getElementById("mvp");

  if (timeCasa) {
    timeCasa.innerHTML = `<img src="logo.png" alt="Miojo Tático" class="team-logo-img" title="Miojo Tático" />`;
  }
  if (placar) {
    const score = Array.isArray(ultimaVitDinamica.score) ? ultimaVitDinamica.score : null;
    placar.innerText = score ? `${score[0]} - ${score[1]}` : "N/A";
  }
  if (dataVitoria) {
    const dtFormatada = formatarData(ultimaVitDinamica.finished_at);
    const mapaName = (ultimaVitDinamica.map_name || "").replace("de_", "").replace("cs_", "").toUpperCase();
    dataVitoria.innerHTML = `📅 ${escapeHtml(dtFormatada)} ${mapaName ? '| ' + escapeHtml(mapaName) : ''}`;
  }
  if (timeFora) {
    timeFora.innerText = !ultimaVitDinamica.data_source || ultimaVitDinamica.data_source === "matchmaking"
      ? "Matchmaking"
      : "Adversário não informado";
  }
  if (mvp) {
    const nomes = ultimaVitDinamica.players.map(p => p.nome).join(", ");
    mvp.innerText = "Destaques: " + (nomes || "Miojo Tático");
  }
}

// Busca todos os mocks em paralelo (com revalidação HTTP em vez de cache-buster)
async function carregarMocks() {
  const jogadoresComMock = siteData.jogadores.filter(j => j.mockFile);
  await Promise.all(jogadoresComMock.map(async (jogador) => {
    if (mockCache[jogador.mockFile]) return;
    try {
      const response = await fetch(jogador.mockFile, { cache: "no-cache" });
      if (response.ok) {
        mockCache[jogador.mockFile] = await response.json();
      }
    } catch (err) {
      console.warn(`Não foi possível carregar o mock de ${jogador.nome}:`, err);
    }
  }));
}

// Preencher jogadores e conectar mocks do Leetify
async function carregarJogadores() {
  const lista = document.getElementById("listaJogadores");
  if (!lista || !siteData || !siteData.jogadores) return;

  await carregarMocks();
  lista.innerHTML = "";

  for (const jogador of siteData.jogadores) {
    const div = document.createElement("div");
    div.className = "card player-card";
    div.setAttribute("role", "button");
    div.setAttribute("tabindex", "0");
    div.setAttribute("aria-label", `Ver detalhes de ${jogador.nome}`);

    const mockData = jogador.mockFile ? mockCache[jogador.mockFile] || null : null;
    let statsHtml = `<div class="player-stats-fallback">Sem dados Leetify</div>`;

    if (mockData) {
      registrarPartidasDoJogador(jogador, mockData);

      const leetifyRating = toNumberOrNull(mockData.ranks?.leetify);
      const winrateVal = toNumberOrNull(mockData.winrate);
      const winratePct = winrateVal !== null ? (winrateVal * 100).toFixed(1) + "%" : "N/A";
      const totalMatches = mockData.total_matches ?? "N/A";

      let ratingClass = "rating-neutral";
      let ratingText = "N/A";

      if (leetifyRating !== null) {
        const formattedVal = (leetifyRating > 0 ? "+" : "") + leetifyRating.toFixed(2);
        ratingClass = leetifyRating >= 0 ? "rating-positive" : "rating-negative";
        ratingText = formattedVal;
      }

      statsHtml = `
        <div class="player-stats">
          <div class="stat-badge ${ratingClass}" title="Rating Leetify">
            <span class="stat-label">Leetify:</span> <strong>${escapeHtml(ratingText)}</strong>
          </div>
          <div class="stat-badge" title="Taxa de Vitória">
            <span class="stat-label">Winrate:</span> <strong>${escapeHtml(winratePct)}</strong>
          </div>
          <div class="stat-badge" title="Total de Partidas">
            <span class="stat-label">Partidas:</span> <strong>${escapeHtml(totalMatches)}</strong>
          </div>
        </div>
      `;
    }

    const targetId = jogador.steam64_id || jogador.leetifyId || mockData?.steam64_id || mockData?.id;
    const leetifyLinkHtml = targetId
      ? `<a href="https://leetify.com/app/profile/${encodeURIComponent(targetId)}" target="_blank" rel="noopener noreferrer" class="leetify-data-link" onclick="event.stopPropagation()">View on Leetify ↗</a>`
      : "";

    div.innerHTML = `
      <img src="${escapeHtml(jogador.foto)}" alt="Foto de ${escapeHtml(jogador.nome)}" class="avatar" />
      <strong class="player-name">${escapeHtml(jogador.nome)}</strong><br>
      <small class="player-role">${escapeHtml(jogador.funcao)}</small>
      <div class="status">${escapeHtml(jogador.status)}</div>
      ${statsHtml}
      ${leetifyLinkHtml}
      <div class="click-hint">🔍 Clique para detalhes</div>
    `;

    // Evento de clique/teclado para abrir o Modal
    div.addEventListener("click", () => {
      abrirModalJogador(jogador, mockData);
    });
    div.addEventListener("keydown", (event) => {
      if (event.target !== div) return;
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        abrirModalJogador(jogador, mockData);
      }
    });

    lista.appendChild(div);
  }

  // Renderiza as seções dependentes dos mocks uma única vez
  renderizarSecoesDinamicas();
}

function renderizarSecoesDinamicas() {
  renderizarHistoricoEquipe();
  atualizarUltimaVitoriaDinamica();
  renderizarHallDaFama();
  inicializarComparadorVersus();
  renderizarRadarDeMapas();
}

// ===== Hall da Fama (Troféus do Time) =====
function encontrarMelhor(players, getter, lowerIsBetter = false) {
  const candidatos = players
    .map(p => ({ p, valor: toNumberOrNull(getter(p.mock)) }))
    .filter(c => c.valor !== null);

  if (candidatos.length === 0) return null;

  candidatos.sort((a, b) => (lowerIsBetter ? a.valor - b.valor : b.valor - a.valor));
  return candidatos[0];
}

function renderizarHallDaFama() {
  const trophyGrid = document.getElementById("trophyGrid");
  if (!trophyGrid || !siteData?.jogadores) return;

  const validPlayers = [];
  for (const j of siteData.jogadores) {
    if (j.mockFile && mockCache[j.mockFile]) {
      validPlayers.push({ jogador: j, mock: mockCache[j.mockFile] });
    }
  }

  if (validPlayers.length === 0) return;

  // Calculando vencedores dos troféus (apenas jogadores com o dado disponível):
  const mvpLeetify = encontrarMelhor(validPlayers, m => m.ranks?.leetify);
  const aimGod = encontrarMelhor(validPlayers, m => m.rating?.aim);
  const fastReaction = encontrarMelhor(validPlayers, m => m.stats?.reaction_time_ms, true);
  const teamFlasher = encontrarMelhor(validPlayers, m => m.stats?.flashbang_hit_friend_per_flashbang);
  const utilMaster = encontrarMelhor(validPlayers, m => m.rating?.utility);

  const trophies = [
    {
      title: "👑 MVP do Leetify",
      desc: "Maior Rating Geral",
      winner: mvpLeetify?.p.jogador,
      val: mvpLeetify ? `${mvpLeetify.valor > 0 ? "+" : ""}${mvpLeetify.valor.toFixed(2)}` : "N/A",
      icon: "🏆"
    },
    {
      title: "🎯 Rei da Mira",
      desc: "Maior Precisão / Aim Rating",
      winner: aimGod?.p.jogador,
      val: aimGod ? `${Math.round(aimGod.valor)} / 100` : "N/A",
      icon: "🎯"
    },
    {
      title: "⚡ Reflexo de Gato",
      desc: "Menor Tempo de Reação",
      winner: fastReaction?.p.jogador,
      val: fastReaction ? `${Math.round(fastReaction.valor)} ms` : "N/A",
      icon: "⚡"
    },
    {
      title: "💣 Terror dos Amigos",
      desc: "Maior Cegador de Aliados",
      winner: teamFlasher?.p.jogador,
      val: teamFlasher ? `${teamFlasher.valor.toFixed(2)} / flash` : "N/A",
      icon: "😵‍💫"
    },
    {
      title: "🛡️ Mestre Utilitário",
      desc: "Melhor Uso de Granadas",
      winner: utilMaster?.p.jogador,
      val: utilMaster ? `${Math.round(utilMaster.valor)} / 100` : "N/A",
      icon: "💣"
    }
  ];

  trophyGrid.innerHTML = trophies.map(t => {
    if (!t.winner) return "";
    return `
      <div class="trophy-card">
        <div class="trophy-icon">${t.icon}</div>
        <div class="trophy-title">${t.title}</div>
        <div class="trophy-desc">${t.desc}</div>
        <div class="trophy-winner">
          <img src="${escapeHtml(t.winner.foto)}" alt="${escapeHtml(t.winner.nome)}" class="trophy-avatar" />
          <div>
            <strong>${escapeHtml(t.winner.nome)}</strong>
            <div class="trophy-val">${escapeHtml(t.val)}</div>
          </div>
        </div>
      </div>
    `;
  }).join("");
}

// ===== Comparador X1 (Modo Versus) =====
function inicializarComparadorVersus() {
  const sel1 = document.getElementById("playerSelect1");
  const sel2 = document.getElementById("playerSelect2");
  if (!sel1 || !sel2 || !siteData?.jogadores) return;

  const validJ = siteData.jogadores.filter(j => j.mockFile && mockCache[j.mockFile]);
  if (validJ.length < 2) return;

  const options = validJ
    .map(j => `<option value="${escapeHtml(j.nome)}">${escapeHtml(j.nome)}</option>`)
    .join("");

  sel1.innerHTML = options;
  sel2.innerHTML = options;

  sel1.selectedIndex = 0;
  sel2.selectedIndex = 1;

  compararJogadores();
}

function compararJogadores() {
  const sel1 = document.getElementById("playerSelect1");
  const sel2 = document.getElementById("playerSelect2");
  const resDiv = document.getElementById("versusResults");
  if (!sel1 || !sel2 || !resDiv || !siteData?.jogadores) return;

  const j1 = siteData.jogadores.find(j => j.nome === sel1.value);
  const j2 = siteData.jogadores.find(j => j.nome === sel2.value);

  if (!j1 || !j2) return;

  const mock1 = (j1.mockFile && mockCache[j1.mockFile]) || {};
  const mock2 = (j2.mockFile && mockCache[j2.mockFile]) || {};

  const pct = (v) => {
    const n = toNumberOrNull(v);
    return n === null ? null : n * 100;
  };

  const statsList = [
    { label: "Rating Leetify", v1: toNumberOrNull(mock1.ranks?.leetify), v2: toNumberOrNull(mock2.ranks?.leetify), fmt: v => (v > 0 ? "+" : "") + v.toFixed(2) },
    { label: "Mira (Aim)", v1: toNumberOrNull(mock1.rating?.aim), v2: toNumberOrNull(mock2.rating?.aim), fmt: v => Math.round(v) + " / 100" },
    { label: "Posicionamento", v1: toNumberOrNull(mock1.rating?.positioning), v2: toNumberOrNull(mock2.rating?.positioning), fmt: v => Math.round(v) + " / 100" },
    { label: "Utilitárias", v1: toNumberOrNull(mock1.rating?.utility), v2: toNumberOrNull(mock2.rating?.utility), fmt: v => Math.round(v) + " / 100" },
    { label: "Winrate", v1: pct(mock1.winrate), v2: pct(mock2.winrate), fmt: v => Math.round(v) + "%" },
    { label: "Tempo de Reação", v1: toNumberOrNull(mock1.stats?.reaction_time_ms), v2: toNumberOrNull(mock2.stats?.reaction_time_ms), fmt: v => Math.round(v) + " ms", lowerIsBetter: true }
  ];

  const rows = statsList.map(st => {
    let win1 = false;
    let win2 = false;

    if (st.v1 !== null && st.v2 !== null && st.v1 !== st.v2) {
      const umVence = st.lowerIsBetter ? st.v1 < st.v2 : st.v1 > st.v2;
      win1 = umVence;
      win2 = !umVence;
    }

    const fmtVal = (v) => (v === null ? "N/A" : st.fmt(v));

    return `
      <div class="versus-row">
        <div class="versus-val ${win1 ? 'winner' : ''}">${escapeHtml(fmtVal(st.v1))}</div>
        <div class="versus-label">${st.label}</div>
        <div class="versus-val ${win2 ? 'winner' : ''}">${escapeHtml(fmtVal(st.v2))}</div>
      </div>
    `;
  }).join("");

  resDiv.innerHTML = `
    <div class="versus-header">
      <div class="versus-player">
        <img src="${escapeHtml(j1.foto)}" alt="${escapeHtml(j1.nome)}" class="versus-avatar" />
        <strong>${escapeHtml(j1.nome)}</strong>
        <small>${escapeHtml(j1.funcao)}</small>
      </div>
      <div class="versus-badge-vs">VS</div>
      <div class="versus-player">
        <img src="${escapeHtml(j2.foto)}" alt="${escapeHtml(j2.nome)}" class="versus-avatar" />
        <strong>${escapeHtml(j2.nome)}</strong>
        <small>${escapeHtml(j2.funcao)}</small>
      </div>
    </div>
    <div class="versus-rows-list">
      ${rows}
    </div>
  `;
}

// ===== Radar de Mapas (Pool da Equipe) =====
function renderizarRadarDeMapas() {
  const mapGrid = document.getElementById("mapGrid");
  if (!mapGrid) return;

  const mapStatsMap = new Map();

  partidasDoTime().forEach(m => {
    if (!m.map_name) return;
    const mapName = formatarNomeMapa(m.map_name);

    if (!mapStatsMap.has(mapName)) {
      mapStatsMap.set(mapName, { mapName, total: 0, wins: 0, losses: 0, ties: 0 });
    }

    const st = mapStatsMap.get(mapName);
    st.total++;
    if (m.outcome === "win") st.wins++;
    else if (m.outcome === "loss") st.losses++;
    else st.ties++;
  });

  const sortedMaps = Array.from(mapStatsMap.values())
    .sort((a, b) => b.total - a.total)
    .slice(0, 6);

  mapGrid.innerHTML = sortedMaps.map(m => {
    const winratePct = m.total > 0 ? clamp(Math.round((m.wins / m.total) * 100), 0, 100) : 0;
    let barColor = "linear-gradient(90deg, #ff4444, #ffaa00)";
    if (winratePct >= 50) barColor = "linear-gradient(90deg, #00c6ff, #00ff9c)";

    return `
      <div class="map-card">
        <div class="map-header">
          <strong>${escapeHtml(m.mapName)}</strong>
          <span class="map-winrate">${winratePct}% Vitória</span>
        </div>
        <div class="map-progress-bg">
          <div class="map-progress-fill" style="width: ${winratePct}%; background: ${barColor}"></div>
        </div>
        <div class="map-details">
          <span>🎮 Jogos: ${m.total}</span>
          <span>🟢 V: ${m.wins} | 🟡 E: ${m.ties} | 🔴 D: ${m.losses}</span>
        </div>
      </div>
    `;
  }).join("");
}

// ===== Renderizar Notícias =====
function renderizarNoticias() {
  const newsGrid = document.getElementById("newsGrid");
  if (!newsGrid || !siteData?.noticias) return;

  newsGrid.innerHTML = siteData.noticias.map((n, index) => `
    <div class="news-card" role="button" tabindex="0" data-news-index="${index}" aria-label="Ler notícia: ${escapeHtml(n.titulo)}">
      <div class="news-category">${escapeHtml(n.categoria)}</div>
      <h3 class="news-title">${escapeHtml(n.titulo)}</h3>
      <div class="news-date">📅 ${escapeHtml(n.data)}</div>
      <p class="news-snippet">${escapeHtml(n.resumo)}</p>
    </div>
  `).join("");

  const abrirPelaIndex = (index) => {
    const noticia = siteData.noticias[index];
    if (noticia) abrirModalNoticia(noticia);
  };

  newsGrid.querySelectorAll(".news-card").forEach(card => {
    const index = Number(card.dataset.newsIndex);
    card.addEventListener("click", () => abrirPelaIndex(index));
    card.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        abrirPelaIndex(index);
      }
    });
  });
}

// ===== Renderizar Loja Oficial =====
function renderizarLoja() {
  const storeGrid = document.getElementById("storeGrid");
  if (!storeGrid || !siteData?.loja) return;

  storeGrid.innerHTML = siteData.loja.map((item, index) => {
    const isEsgotado = item.status === "esgotado";
    const btnText = isEsgotado ? "Esgotado" : "🛒 Comprar";
    const btnClass = isEsgotado ? "btn-disabled" : "btn-buy";
    const attrs = isEsgotado ? "disabled" : `data-item-index="${index}"`;

    return `
      <div class="store-card">
        <span class="store-badge">${escapeHtml(item.tag)}</span>
        <img src="${escapeHtml(item.foto)}" alt="${escapeHtml(item.nome)}" class="store-img" />
        <h3 class="store-item-name">${escapeHtml(item.nome)}</h3>
        <div class="store-price">${escapeHtml(item.preco)}</div>
        <button type="button" class="${btnClass}" ${attrs}>${btnText}</button>
      </div>
    `;
  }).join("");

  storeGrid.querySelectorAll(".btn-buy[data-item-index]").forEach(btn => {
    btn.addEventListener("click", () => {
      const item = siteData.loja[Number(btn.dataset.itemIndex)];
      if (item) adicionarAoCarrinho(item.nome);
    });
  });
}

function adicionarAoCarrinho(nomeItem) {
  alert(`🛒 [LOJA MIOJO] "${nomeItem}" foi adicionado ao seu carrinho fictício!`);
}

// ===== Renderizar Patrocinadores =====
function renderizarPatrocinadores() {
  const sponsorsGrid = document.getElementById("sponsorsGrid");
  if (!sponsorsGrid || !siteData?.patrocinadores) return;

  sponsorsGrid.innerHTML = siteData.patrocinadores.map(s => `
    <div class="sponsor-card">
      <div class="sponsor-icon">${escapeHtml(s.icone)}</div>
      <strong class="sponsor-name">${escapeHtml(s.nome)}</strong>
      <small class="sponsor-type">${escapeHtml(s.tipo)}</small>
    </div>
  `).join("");
}

// ===== Controle do Modal =====
function abrirModal() {
  const modal = document.getElementById("playerModal");
  if (!modal) return;
  ultimoFocoModal = document.activeElement;
  modal.classList.add("show");
  document.body.classList.add("modal-open");
  const closeBtn = modal.querySelector(".modal-close");
  if (closeBtn) closeBtn.focus();
}

function fecharModalDirect() {
  const modal = document.getElementById("playerModal");
  if (!modal || !modal.classList.contains("show")) return;
  modal.classList.remove("show");
  document.body.classList.remove("modal-open");
  if (ultimoFocoModal && typeof ultimoFocoModal.focus === "function") {
    ultimoFocoModal.focus();
  }
  ultimoFocoModal = null;
}

// Lógica de Renderização do Modal do Jogador
function abrirModalJogador(jogador, mockData) {
  const modalBody = document.getElementById("modalBody");
  if (!modalBody) return;

  let ratingsSection = "";
  let keyStatsGrid = "";
  let recentMatchesHtml = "";

  if (mockData) {
    // Rating Bars (Mira, Posicionamento, Utilitárias)
    if (mockData.rating) {
      const aim = clamp(Math.round(toNumberOrNull(mockData.rating.aim) ?? 0), 0, 100);
      const pos = clamp(Math.round(toNumberOrNull(mockData.rating.positioning) ?? 0), 0, 100);
      const util = clamp(Math.round(toNumberOrNull(mockData.rating.utility) ?? 0), 0, 100);

      ratingsSection = `
        <div class="modal-section-title">📊 Habilidades (Leetify Rating)</div>
        <div class="rating-bar-group">
          <div class="rating-bar-header"><span>🎯 Mira (Aim)</span><strong>${aim} / 100</strong></div>
          <div class="rating-bar-bg"><div class="rating-bar-fill" style="width: ${aim}%"></div></div>
        </div>
        <div class="rating-bar-group">
          <div class="rating-bar-header"><span>📍 Posicionamento</span><strong>${pos} / 100</strong></div>
          <div class="rating-bar-bg"><div class="rating-bar-fill" style="width: ${pos}%"></div></div>
        </div>
        <div class="rating-bar-group">
          <div class="rating-bar-header"><span>💣 Utilitárias</span><strong>${util} / 100</strong></div>
          <div class="rating-bar-bg"><div class="rating-bar-fill" style="width: ${util}%"></div></div>
        </div>
      `;
    }

    // Calcular Melhor Mapa com base na média do leetify_rating das partidas recentes
    let melhorMapaStr = "N/A";
    if (Array.isArray(mockData.recent_matches) && mockData.recent_matches.length > 0) {
      const mapRatingsMap = new Map();
      mockData.recent_matches.forEach(m => {
        const ratingPartida = toNumberOrNull(m.leetify_rating);
        if (!m.map_name || ratingPartida === null) return;
        const mapName = formatarNomeMapa(m.map_name);

        if (!mapRatingsMap.has(mapName)) {
          mapRatingsMap.set(mapName, { mapName, total: 0, count: 0 });
        }
        const st = mapRatingsMap.get(mapName);
        st.total += ratingPartida;
        st.count++;
      });

      const best = Array.from(mapRatingsMap.values())
        .map(m => ({ mapName: m.mapName, avg: m.total / m.count }))
        .sort((a, b) => b.avg - a.avg)[0];

      if (best) {
        const formattedRating = (best.avg > 0 ? "+" : "") + Number(best.avg).toFixed(2);
        melhorMapaStr = `${best.mapName} (${formattedRating})`;
      }
    }

    // Key Stats Grid (Reação, Flash nos Amigos, Winrate, HS %, Duetos, Melhor Mapa)
    const reactionVal = toNumberOrNull(mockData.stats?.reaction_time_ms);
    const reactionTime = reactionVal !== null ? Math.round(reactionVal) + " ms" : "N/A";
    const teamFlashedVal = toNumberOrNull(mockData.stats?.flashbang_hit_friend_per_flashbang);
    const teamFlashed = teamFlashedVal !== null ? teamFlashedVal.toFixed(2) : "N/A";
    const winrateVal = toNumberOrNull(mockData.winrate);
    const winratePct = winrateVal !== null ? (winrateVal * 100).toFixed(1) + "%" : "N/A";
    const totalMatches = mockData.total_matches ?? "N/A";
    const hsVal = toNumberOrNull(mockData.stats?.accuracy_head);
    const hsPct = hsVal !== null ? Math.round(hsVal) + "%" : "N/A";
    const duelsVal = toNumberOrNull(mockData.stats?.t_opening_duel_success_percentage);
    const duelsPct = duelsVal !== null ? Math.round(duelsVal) + "%" : "N/A";

    keyStatsGrid = `
      <div class="modal-section-title">⚡ Estatísticas em Jogo</div>
      <div class="modal-stats-grid">
        <div class="modal-stat-card">
          <div class="lbl">Tempo Reação</div>
          <div class="val">${escapeHtml(reactionTime)}</div>
        </div>
        <div class="modal-stat-card">
          <div class="lbl">Flash em Amigos</div>
          <div class="val">${escapeHtml(teamFlashed)}</div>
        </div>
        <div class="modal-stat-card">
          <div class="lbl">Winrate</div>
          <div class="val">${escapeHtml(winratePct)}</div>
        </div>
        <div class="modal-stat-card">
          <div class="lbl">Total Jogos</div>
          <div class="val">${escapeHtml(totalMatches)}</div>
        </div>
        <div class="modal-stat-card">
          <div class="lbl">% Headshot</div>
          <div class="val">${escapeHtml(hsPct)}</div>
        </div>
        <div class="modal-stat-card">
          <div class="lbl">Duetos Abertura</div>
          <div class="val">${escapeHtml(duelsPct)}</div>
        </div>
        <div class="modal-stat-card" style="grid-column: span 2;">
          <div class="lbl">🗺️ Melhor Mapa</div>
          <div class="val" style="font-size: 14px;">${escapeHtml(melhorMapaStr)}</div>
        </div>
      </div>
    `;

    // Recent Matches
    if (Array.isArray(mockData.recent_matches) && mockData.recent_matches.length > 0) {
      const sorted = [...mockData.recent_matches].sort((a, b) => new Date(b.finished_at || 0) - new Date(a.finished_at || 0));
      const top3 = sorted.slice(0, 3);
      const rows = top3.map(m => {
        let outcomeClass = "outcome-tie";
        let outcomeLabel = "Empate";
        if (m.outcome === "win") { outcomeClass = "outcome-win"; outcomeLabel = "Vitória"; }
        else if (m.outcome === "loss") { outcomeClass = "outcome-loss"; outcomeLabel = "Derrota"; }

        const scoreStr = Array.isArray(m.score) ? `${m.score[0]} - ${m.score[1]}` : "";
        const mapFormatted = formatarNomeMapa(m.map_name);
        const dtFormatada = formatarData(m.finished_at);
        return `
          <div class="modal-match-row">
            <div>
              <strong>${escapeHtml(mapFormatted)}</strong>
              <small style="color:#888; display:block;">📅 ${escapeHtml(dtFormatada)} | Placar: ${escapeHtml(scoreStr)}</small>
            </div>
            <div class="${outcomeClass}">${outcomeLabel}</div>
          </div>
        `;
      }).join("");

      recentMatchesHtml = `
        <div class="modal-section-title">📜 Últimas Partidas (Leetify)</div>
        <div class="modal-matches-list">${rows}</div>
      `;
    }
  } else {
    ratingsSection = `
      <div style="padding: 20px 0; text-align: center; color: #aaa; font-style: italic;">
        Sem dados de estatísticas sincronizados do Leetify (Jogador atualmente AFK ou em férias).
      </div>
    `;
  }

  const steamNick = mockData?.name ? `Steam: ${mockData.name}` : "Membro Miojo Tático";
  const targetId = jogador.steam64_id || jogador.leetifyId || mockData?.steam64_id || mockData?.id;
  const leetifyModalLink = targetId
    ? `<a href="https://leetify.com/app/profile/${encodeURIComponent(targetId)}" target="_blank" rel="noopener noreferrer" class="leetify-data-link" style="margin-top: 6px;">View on Leetify ↗</a>`
    : "";

  modalBody.innerHTML = `
    <div class="modal-header-info">
      <img src="${escapeHtml(jogador.foto)}" alt="${escapeHtml(jogador.nome)}" class="modal-avatar" />
      <div class="modal-title-group">
        <h2 id="modalHeading">${escapeHtml(jogador.nome)}</h2>
        <div class="modal-steam-name">${escapeHtml(steamNick)}</div>
        <div class="status">${escapeHtml(jogador.status)}</div>
        ${leetifyModalLink}
      </div>
    </div>
    ${ratingsSection}
    ${keyStatsGrid}
    ${recentMatchesHtml}
  `;

  abrirModal();
}

// Modal de Notícia (usa o conteúdo completo cadastrado em data.js)
function abrirModalNoticia(noticia) {
  const modalBody = document.getElementById("modalBody");
  if (!modalBody) return;

  modalBody.innerHTML = `
    <div class="modal-header-info">
      <div class="modal-title-group">
        <div class="news-category">${escapeHtml(noticia.categoria)}</div>
        <h2 id="modalHeading" class="news-modal-title">${escapeHtml(noticia.titulo)}</h2>
        <div class="modal-steam-name">📅 ${escapeHtml(noticia.data)}</div>
      </div>
    </div>
    <p class="news-modal-body">${escapeHtml(noticia.conteudo || noticia.resumo)}</p>
  `;

  abrirModal();
}

function fecharModal(event) {
  if (event.target.id === "playerModal") {
    fecharModalDirect();
  }
}

// Fechar com ESC e prender o foco dentro do modal enquanto estiver aberto
document.addEventListener("keydown", (e) => {
  const modal = document.getElementById("playerModal");
  if (!modal || !modal.classList.contains("show")) return;

  if (e.key === "Escape") {
    fecharModalDirect();
    return;
  }

  if (e.key === "Tab") {
    const focaveis = modal.querySelectorAll('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])');
    if (focaveis.length === 0) return;
    const primeiro = focaveis[0];
    const ultimo = focaveis[focaveis.length - 1];

    if (e.shiftKey && document.activeElement === primeiro) {
      e.preventDefault();
      ultimo.focus();
    } else if (!e.shiftKey && document.activeElement === ultimo) {
      e.preventDefault();
      primeiro.focus();
    }
  }
});

// Inicializar na carga da página
document.addEventListener("DOMContentLoaded", () => {
  preencherVitoria();
  preencherPartidas();
  carregarJogadores();
  renderizarNoticias();
  renderizarLoja();
  renderizarPatrocinadores();
  setupMobileMenuAutoClose();
  setupScrollspy();
});
