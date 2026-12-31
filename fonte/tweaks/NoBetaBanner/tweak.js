// NoBetaBanner - fecha sozinho o alerta "há uma atualização disponível" do iOS beta.
// O alerta é um UIAlertController numa SBAlertItemWindow; o texto só é confiável nele.

const TEXTOS = [
  /new (iOS|iPadOS) update is (now )?available/i,
  /update from the (iOS|iPadOS).*beta/i,
  /(nova )?atualiza[cç][aã]o d[oe] (iOS|iPadOS).*dispon[ií]vel/i,
];

const ler = (obj, nome) => {
  try {
    if (!obj || !obj.respondsToSelector_(nome)) return "";
    return String(obj[nome]() || "");
  } catch (e) { return ""; }
};

const ehAviso = alerta => {
  const texto = ler(alerta, "title") + " " + ler(alerta, "message");
  return TEXTOS.some(r => r.test(texto));
};

// Só age se houver um único botão ("Close"/"Fechar"), para nunca escolher outra ação.
const botaoUnico = alerta => {
  try {
    const acoes = alerta.actions();
    return acoes.length === 1 && alerta.respondsToSelector_("_dismissWithAction:") ? acoes[0] : null;
  } catch (e) { return null; }
};

// Antes de aparecer: deixa invisível para não piscar.
hook("UIAlertController", "viewWillAppear:", (self, orig, animated) => {
  orig(animated);
  if (!ehAviso(self)) return;
  const esconder = pref("enabled") && botaoUnico(self);
  self.view().setAlpha_(esconder ? 0 : 1);
});

// Depois de aparecer: aciona o botão de fechar.
hook("UIAlertController", "viewDidAppear:", (self, orig, animated) => {
  orig(animated);
  if (!pref("enabled") || !ehAviso(self)) return;
  const botao = botaoUnico(self);
  if (pref("debug")) log("aviso de update:", botao ? "fechando" : "sem botão único, deixei na tela");
  if (!botao) return;
  after(0.05, () => {
    try { self.call("_dismissWithAction:", botao); }
    catch (e) { log("não consegui fechar:", String(e)); }
  });
  // Se não fechar, volta a mostrar: um alerta invisível travaria os toques.
  after(1.5, () => {
    try { if (self.view().window()) self.view().setAlpha_(1); } catch (e) {}
  });
});

log("NoBetaBanner 1.2 ativo no iOS", device.system);
