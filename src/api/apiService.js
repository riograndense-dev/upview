import api from "./requests";
import { buildRefreshBody, clearAccessToken, setAccessToken } from "../utils/token";

const withRequiredAuth = (options = {}) => ({ ...options, requireAuth: true });
const withWhatsAppAuth = (options = {}) => ({
    ...options,
    requireAuth: true,
    // O proxy do WhatsApp pode devolver 401 sem invalidar a sessão da API.
    refreshOnUnauthorized: false,
});

/**
 * Service layer centralizado com funções para todos os endpoints
 * definidos em docs/openapi.json.
 *
 * Cada função mapeia 1:1 para um endpoint do backend, mantendo a
 * assinatura de parâmetros alinhada ao OpenAPI spec.
 */

// ── Catálogos ─────────────────────────────────────────────────────────

/** GET / — Página inicial / health check */
export const home = () =>
    api.getData("/");

/** GET /catalog — Catálogo com imagens do iSA */
export const catalog = (params, options = {}) =>
    api.getData("/catalog", params, options);

/** GET /departments/ — Lista de departamentos paginada */
export const departments = (params, options = {}) =>
    api.getData("/departments/", params, options);

/** GET /departments/{id}/categories — Categorias de um departamento */
export const categoriesByDepartment = (id, params, options = {}) =>
    api.getData(`/departments/${id}/categories`, params, options);

/** GET /product/random — Produto aleatório */
export const productRandom = (options = {}) =>
    api.getData("/product/random", undefined, options);

// ── Comunicação ───────────────────────────────────────────────────────

/** POST /channel/mail — Envio de formulário de contato */
export const sendMail = (form, options = {}) =>
    api.postData("/channel/mail", form, options);

// ── Auth ──────────────────────────────────────────────────────────────

/** POST /auth/login — Autenticação via username/password */
export const login = async (usuario, senha) => {
    const data = await api.postData(
        "/auth/login",
        { "usuario": usuario, "senha": senha },
        { skipAuthRefresh: true },
    );
    setAccessToken(data.access_token, data.expires_in);
    return data;
}

/** POST /auth/refresh — Renova e rotaciona os tokens da sessão */
export const refresh = (refreshToken = null) =>
    api.refreshAccessToken(refreshToken);

/** POST /auth/logout — Encerra sessão */
export const logout = async (refreshToken = null) => {
    try {
        return await api.postData(
            "/auth/logout",
            buildRefreshBody(refreshToken),
            { skipAuthRefresh: true },
        );
    } finally {
        clearAccessToken();
    }
}

/** GET /auth/me — Dados do usuário autenticado */
export const me = () =>{
    const data = api.getData("/auth/me", undefined, withRequiredAuth());
    return data;
}

// ── Clientes ──────────────────────────────────────────────────────────

/** GET /clients/ — Lista de clientes com busca e paginação */
export const listClients = (params, options = {}) =>
    api.getData("/clients/", params, options);

/** GET /clients/{codcli} — Dados de um cliente específico */
export const getClient = (codcli, options = {}) =>
    api.getData(`/clients/${codcli}`, undefined, options);

/** GET /clients/{codcli}/prestacoes — Cliente com suas prestações */
export const getClientPrestacoes = (codcli, params, options = {}) =>
    api.getData(`/clients/${codcli}/prestacoes`, params, options);

// ── Prestações ────────────────────────────────────────────────────────

/** GET /prestacoes/ — Lista de prestações com filtros e busca */
export const listPrestacoes = (params, options = {}) =>
    api.getData("/prestacoes/", params, options);

/**
 * GET /prestacoes/?codusur={codusur} — Prestações de um vendedor específico.
 * O endpoint /prestacoes/ aceita o filtro `codusur` (documentado em openapi.json);
 * não há um endpoint dedicado por vendedor.
 */
export const listPrestacoesByVendedor = (codusur, params, options = {}) =>
    api.getData("/prestacoes/", { codusur, ...params }, options);

/** GET /prestacoes/vencidas — Prestações vencidas nos últimos N dias */
export const listPrestacoesVencidas = (params, options = {}) =>
    api.getData("/prestacoes/vencidas", params, options);

/** GET /prestacoes/a-vencer — Prestações a vencer nos próximos N dias */
export const listPrestacoesAVencer = (params, options = {}) =>
    api.getData("/prestacoes/a-vencer", params, options);

/**
 * GET /prestacoes/a-vencer/por-dia — Total a receber e quantidade
 * agrupados por data de vencimento. Muito mais eficiente que paginar
 * individualmente e somar no cliente.
 */
export const listPrestacoesAVencerPorDia = (params, options = {}) =>
    api.getData("/prestacoes/a-vencer/por-dia", params, options);

/**
 * GET /prestacoes/broadcast-cobranca - Clientes, telefones e prestacoes ja
 * agrupados para a tela de broadcast. O endpoint também recebe busca, data,
 * valor mínimo e paginação, retornando os identificadores das prestações.
 * O limite de 100 continua valendo para os clientes enviados no POST.
 */
export const listBroadcastCobranca = (params, options = {}) =>
    api.getData("/prestacoes/broadcast-cobranca", params, withRequiredAuth(options));

/**
 * PATCH /prestacoes/{duplic}/{prest}/observacao ou /prestacoes/{duplic}/observacao
 * Cria ou atualiza observação de uma prestação específica (duplicata + parcela opcional).
 */
export const updatePrestacaoObservacao = (duplic, observacao, prest = null, options = {}) => {
    if (prest != null) {
        return api.patchData(`/prestacoes/${duplic}/${prest}/observacao`, { observacao }, options);
    }
    return api.patchData(`/prestacoes/${duplic}/observacao`, { observacao }, options);
};

/** GET /boleto/sicredi — Gera o PDF de um boleto Sicredi pela linha digitável. */
export const getBoletoSicredi = (linhaDigitavel, options = {}) =>
    api.getBlob("/boleto/sicredi", { linha_digitavel: linhaDigitavel, download: true }, options);

/** GET /boleto/banrisul — Gera o PDF de um boleto Banrisul pela linha digitável. */
export const getBoletoBanrisul = (linhaDigitavel, options = {}) =>
    api.getBlob("/boleto/banrisul", { linha_digitavel: linhaDigitavel, download: true }, options);

/** GET /boleto/safra — Gera o PDF de um boleto Safra pela linha digitável. */
export const getBoletoSafra = (linhaDigitavel, options = {}) =>
    api.getBlob("/boleto/safra", { linha_digitavel: linhaDigitavel, download: true }, options);

/** GET /boleto/bb — Gera o PDF (2ª via) de um boleto Banco do Brasil pela linha digitável. */
export const getBoletoBB = (linhaDigitavel, options = {}) =>
    api.getBlob("/boleto/bb", { linha_digitavel: linhaDigitavel, download: true }, options);

// ── WhatsApp ─────────────────────────────────────────────────────────

const WPP_PREFIX = "/wpp/api/v1";

/** GET /wpp/api/v1/session/status — Estado da conexão com o WhatsApp. */
export const getWhatsAppSessionStatus = (options = {}) =>
    api.getData(`${WPP_PREFIX}/session/status`, undefined, withWhatsAppAuth(options));

/** GET /wpp/api/v1/session/qr — QR ativo para vincular um aparelho. */
export const getWhatsAppQr = (options = {}) =>
    api.getData(`${WPP_PREFIX}/session/qr`, undefined, withWhatsAppAuth(options));

/** POST /wpp/api/v1/session/reconnect — Solicita uma nova conexão. */
export const reconnectWhatsApp = (options = {}) =>
    api.postData(`${WPP_PREFIX}/session/reconnect`, undefined, withWhatsAppAuth(options));

/** POST /wpp/api/v1/session/logout — Desvincula o aparelho e apaga as credenciais. */
export const logoutWhatsApp = (options = {}) =>
    api.postData(`${WPP_PREFIX}/session/logout`, undefined, withWhatsAppAuth(options));

/** POST /wpp/api/v1/messages/send — Envia a cobrança para até 100 clientes. */
export const sendWhatsAppBilling = (clientes, options = {}) =>
    api.postData(`${WPP_PREFIX}/messages/send`, { clientes }, withWhatsAppAuth(options));

/** GET /wpp/api/v1/messages/templates — Textos atuais das mensagens de cobrança. */
export const getWhatsAppTemplates = (options = {}) =>
    api.getData(`${WPP_PREFIX}/messages/templates`, undefined, withWhatsAppAuth(options));

/** PATCH /wpp/api/v1/messages/templates — Altera parcialmente os textos das mensagens. */
export const updateWhatsAppTemplates = (changes, options = {}) =>
    api.patchData(`${WPP_PREFIX}/messages/templates`, changes, withWhatsAppAuth(options));

/** DELETE /wpp/api/v1/messages/templates — Restaura os textos padrão das mensagens. */
export const resetWhatsAppTemplates = (options = {}) =>
    api.deleteData(`${WPP_PREFIX}/messages/templates`, withWhatsAppAuth(options));

// ── Vendedores & Relatórios ─────────────────────────────────────────────

/** GET /user/ — Lista de vendedores (usuários Winthor) */
export const listVendedores = (params, options = {}) =>
    api.getData("/user/", params, options);

/**
 * GET /user/?codusur={codusur} — Usuário (vendedor) específico.
 * Retorna o objeto UsuarioResponse ou null quando não encontrado.
 */
export const getVendedor = async (codusur, options = {}) => {
    const data = await api.getData("/user/", { codusur }, options);
    return (Array.isArray(data) ? data : []).find((u) => u?.CODUSUR === codusur) ?? null;
};

/** GET /relatorios/vendas-por-vendedor — Relatório de vendas por vendedor */
export const getVendasPorVendedor = (params, options = {}) =>
    api.getData("/relatorios/vendas-por-vendedor", params, options);


