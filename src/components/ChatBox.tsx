import { useEffect, useState } from "react";
import "./ChatBox.css";

interface Message {
  question: string;
  answer: string;
}

/**
 * Estado do consentimento para usar a IA:
 * - "carregando": ainda consultando a API;
 * - "pendente": o usuário precisa aceitar o termo antes de perguntar;
 * - "aceito": pode perguntar;
 * - "desconhecido": não deu para consultar (ex.: serviço de IA fora); o chat segue normal
 *   e, se o termo for exigido, a própria resposta da pergunta avisa.
 */
type Consentimento = "carregando" | "pendente" | "aceito" | "desconhecido";

const API = import.meta.env.VITE_API_URL;
const ERRO_PADRAO = "Não foi possível responder agora. Tente novamente em instantes.";

function authHeaders(): Record<string, string> {
  const token = localStorage.getItem("token");
  return { "Content-Type": "application/json", Authorization: `Bearer ${token}` };
}

/** Lê o JSON de erro da API sem quebrar se o corpo vier vazio. */
async function lerErro(res: Response): Promise<{ message?: string; code?: string }> {
  try {
    return await res.json();
  } catch {
    return {};
  }
}

export function ChatBox() {
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);
  const [consentimento, setConsentimento] = useState<Consentimento>("carregando");
  const [versaoTermo, setVersaoTermo] = useState<string | null>(null);
  const [avisoTermo, setAvisoTermo] = useState<string | null>(null);

  async function carregarConsentimento() {
    try {
      const res = await fetch(`${API}/ia/consentimento`, { headers: authHeaders() });
      if (!res.ok) {
        setConsentimento("desconhecido");
        return;
      }
      const data: { aceito: boolean; versao_atual: string } = await res.json();
      setVersaoTermo(data.versao_atual);
      setConsentimento(data.aceito ? "aceito" : "pendente");
    } catch {
      setConsentimento("desconhecido");
    }
  }

  useEffect(() => {
    carregarConsentimento();
  }, []);

  async function aceitarTermo() {
    setAvisoTermo(null);
    if (!versaoTermo) {
      // Ainda não sabemos a versão atual: busca de novo antes de aceitar
      await carregarConsentimento();
      return;
    }
    const res = await fetch(`${API}/ia/consentimento`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ versao: versaoTermo }),
    });
    if (res.ok) {
      setConsentimento("aceito");
    } else if (res.status === 409) {
      // O termo mudou enquanto a tela estava aberta: mostra a versão nova
      setAvisoTermo((await lerErro(res)).message ?? "O termo foi atualizado. Leia e aceite de novo.");
      await carregarConsentimento();
    } else {
      setAvisoTermo((await lerErro(res)).message ?? "Não foi possível registrar o aceite agora.");
    }
  }

  async function desligarIa() {
    const res = await fetch(`${API}/ia/consentimento`, { method: "DELETE", headers: authHeaders() });
    if (res.ok) {
      setMessages([]);
      setConsentimento("pendente");
    }
  }

  async function handleAsk() {
    if (!question.trim()) return;
    setLoading(true);
    try {
      const res = await fetch(`${API}/insight/ask`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ question }),
      });

      if (res.ok) {
        const { answer } = await res.json();
        setMessages((prev) => [...prev, { question, answer }]);
        setQuestion("");
        return;
      }

      const erro = await lerErro(res);
      if (res.status === 403 && erro.code === "ai_consent_required") {
        // O termo é exigido (ou mudou de versão): mostra o termo, sem perder a pergunta digitada
        await carregarConsentimento();
        setConsentimento("pendente");
        return;
      }
      setMessages((prev) => [...prev, { question, answer: erro.message?.trim() || ERRO_PADRAO }]);
      setQuestion("");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="chat-box">
      <div className="chat-box__header">
        <h2>Pergunte sobre seus gastos</h2>
        {consentimento === "aceito" && (
          <button className="chat-box__link" onClick={desligarIa}>
            Desligar a IA
          </button>
        )}
      </div>

      {consentimento === "carregando" && <p className="chat-box__empty">Carregando…</p>}

      {consentimento === "pendente" && (
        <div className="chat-box__consent">
          <h3>Antes de usar a IA</h3>
          <p>A IA é usada no chat e na sugestão de categoria ao importar o extrato. Ela envia ao Google (API Gemini):</p>
          <ul>
            <li>no chat: a sua pergunta, os totais gastos nos últimos 3 meses e por categoria, e a sua renda e meta de economia, se cadastradas;</li>
            <li>na importação: a descrição dos gastos que o seu histórico não reconheceu (sem valor e sem data), os nomes das suas categorias e alguns gastos antigos como exemplo.</li>
          </ul>
          <p>
            CPF, e-mail e telefone escritos no texto são escondidos antes do envio. Nome, senha,
            dados bancários, valores e datas dos gastos nunca são enviados. No plano gratuito, o
            Google pode usar o conteúdo enviado para melhorar os produtos dele.
          </p>
          <p>
            Não guardamos o texto das perguntas nem das respostas. Guardamos os registros de uso (data,
            tokens e tempo de resposta) e, ao importar, a categoria sugerida e a escolhida; tudo é apagado
            depois de 90 dias. Você pode desligar a IA quando quiser.
          </p>
          {avisoTermo && <p className="chat-box__consent-alert">{avisoTermo}</p>}
          <button className="chat-box__send chat-box__consent-accept" onClick={aceitarTermo}>
            Concordo e quero usar a IA
          </button>
        </div>
      )}

      {(consentimento === "aceito" || consentimento === "desconhecido") && (
        <>
          <div className="chat-box__messages">
            {messages.length === 0 && (
              <p className="chat-box__empty">
                Ex: "quanto gastei com Lazer esse mês?" ou "estou perto da minha meta?"
              </p>
            )}
            {messages.map((m, i) => (
              <div key={i} className="chat-box__message">
                <div className="chat-box__bubble chat-box__bubble--question">{m.question}</div>
                <div className="chat-box__bubble chat-box__bubble--answer">{m.answer}</div>
              </div>
            ))}
          </div>

          <div className="chat-box__input-row">
            <input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleAsk()}
              placeholder="Ex: quanto gastei com Lazer esse mês?"
            />
            <button className="chat-box__send" onClick={handleAsk} disabled={loading}>
              {loading ? "..." : "Enviar"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
