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

const invisivel = () => pref("modo") !== "Fechar sozinho";

const janelaDe = alerta => {
  try { return alerta.view().window(); } catch (e) { return null; }
};
const opacidade = (obj, valor) => {
  try { if (obj) obj.setAlpha_(valor); } catch (e) {}
};

// "Não mostrar": esconde o alerta e a janela dele (inclusive o fundo escurecido).
// Qualquer outro alerta volta a ter a janela visível.
const preparar = alerta => {
  const janela = janelaDe(alerta);
  const esconder = pref("enabled") && invisivel() && ehAviso(alerta) && botaoUnico(alerta);
  if (esconder) {
    opacidade(alerta.view(), 0);
    opacidade(janela, 0);
  } else {
    opacidade(janela, 1);
  }
};

hook("UIAlertController", "viewWillAppear:", (self, orig, animated) => {
  orig(animated);
  preparar(self);
});

// Depois de aparecer: aciona o botão de fechar.
hook("UIAlertController", "viewDidAppear:", (self, orig, animated) => {
  orig(animated);
  preparar(self);
  if (!pref("enabled") || !ehAviso(self)) return;
  const botao = botaoUnico(self);
  if (pref("debug")) log("aviso de update:", botao ? "fechando (" + pref("modo") + ")" : "sem botão único, deixei na tela");
  if (!botao) return;
  const janela = janelaDe(self);
  after(0.05, () => {
    try { self.call("_dismissWithAction:", botao); }
    catch (e) { log("não consegui fechar:", String(e)); }
  });
  // Restaura a janela; se o alerta não fechou, volta a mostrá-lo para não travar os toques.
  after(1.5, () => {
    opacidade(janela, 1);
    if (janelaDe(self)) opacidade(self.view(), 1);
  });
});

// Registra o tipo do alerta, para um dia bloqueá-lo antes de ser criado.
hook("SBAlertItemsController", "activateAlertItem:", (self, orig, item) => {
  if (pref("debug")) log("alerta criado:", String(item.description()).split(/[:;]/)[0]);
  orig(item);
});

log("NoBetaBanner 1.3 ativo no iOS", device.system);
