// NoBetaBanner - esconde o aviso "há uma atualização disponível" do iOS beta.
// Cobre os dois caminhos do SpringBoard: alerta (pop-up) e notificação (banner).

// Textos do aviso, em português e inglês.
const TEXTOS = [
  /new (iOS|iPadOS) update is (now )?available/i,
  /update from the (current )?(iOS|iPadOS).*beta/i,
  /(nova )?atualiza[cç][aã]o d[oe] (iOS|iPadOS).*dispon[ií]vel/i,
  /atualize (a partir )?d[ao].*beta/i,
  /(iOS|iPadOS) [\d.]+ .*(is now available|est[aá] dispon[ií]vel)/i,
];

const ler = (obj, nome) => {
  try {
    if (!obj || !obj.respondsToSelector_(nome)) return "";
    return String(obj[nome]() || "");
  } catch (e) { return ""; }
};

const bate = texto => TEXTOS.some(r => r.test(texto));

function bloquear(origem, texto) {
  const sim = bate(texto);
  if (pref("debug") && texto.trim()) log(origem, sim ? "[AVISO DE UPDATE]" : "[outro]", texto);
  return sim && pref("enabled");
}

// 1) Pop-up (alerta do sistema)
const textoDoAlerta = item =>
  [ler(item, "alertHeader"), ler(item, "alertMessage"), ler(item, "alertSource")].join(" ");

hook("SBAlertItemsController", "activateAlertItem:", (self, orig, item) => {
  if (!bloquear("alerta", textoDoAlerta(item))) orig(item);
});
hook("SBAlertItemsController", "activateAlertItem:animated:", (self, orig, item, animated) => {
  if (!bloquear("alerta", textoDoAlerta(item))) orig(item, animated);
});

// 2) Banner de notificação
hook("NCNotificationDispatcher", "postNotificationWithRequest:", (self, orig, req) => {
  let texto = "";
  try {
    const c = req.content();
    texto = [ler(c, "title"), ler(c, "message"), ler(req, "sectionIdentifier")].join(" ");
  } catch (e) {}
  if (!bloquear("notificacao", texto)) orig(req);
});

log("NoBetaBanner ativo no iOS", device.system);

// Diagnóstico: procura o aviso na tela e registra quais views o mostram.
const vistos = {};
every(2, () => {
  if (!pref("debug")) return;
  for (const label of views("UILabel")) {
    const texto = ler(label, "text");
    if (!bate(texto)) continue;
    const cadeia = [];
    for (let v = label; v && cadeia.length < 25; v = v.superview())
      cadeia.push(String(v.description()).split(/[:;]/)[0].replace("<", ""));
    const caminho = cadeia.join(" < ");
    if (!vistos[caminho]) { vistos[caminho] = true; log("[NA TELA]", texto, "|", caminho); }
  }
});
