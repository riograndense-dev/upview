// Diagnóstico de telefones para o envio pelo WhatsApp.
// Só confere o formato (DDI, DDD, quantidade de dígitos). Se o número
// tem conta no WhatsApp, só a API consegue verificar.

const DDDS_VALIDOS = new Set([
    11, 12, 13, 14, 15, 16, 17, 18, 19,
    21, 22, 24, 27, 28,
    31, 32, 33, 34, 35, 37, 38,
    41, 42, 43, 44, 45, 46, 47, 48, 49,
    51, 53, 54, 55,
    61, 62, 63, 64, 65, 66, 67, 68, 69,
    71, 73, 74, 75, 77, 79,
    81, 82, 83, 84, 85, 86, 87, 88, 89,
    91, 92, 93, 94, 95, 96, 97, 98, 99,
]);

const PRIORIDADE = { ok: 0, warning: 1, invalid: 2, empty: 3 };

const resultado = (status, digits, issue = '') => ({ status, digits, issue });

function analisarNacional(nacional, digits) {
    const ddd = Number(nacional.slice(0, 2));
    const assinante = nacional.slice(2);

    if (!DDDS_VALIDOS.has(ddd)) {
        return resultado('invalid', digits, `DDD ${nacional.slice(0, 2)} não existe`);
    }

    if (assinante.length === 9) {
        if (assinante[0] !== '9') {
            return resultado('invalid', digits, 'Celular com 9 dígitos deve começar com 9');
        }
        // Número nacional sem o 55 é o formato comum do cadastro: não é erro.
        return resultado('ok', digits);
    }

    // 8 dígitos depois do DDD.
    if (/^[6-9]/.test(assinante)) return resultado('warning', digits, 'Celular sem o 9 na frente');
    if (/^[2-5]/.test(assinante)) return resultado('warning', digits, 'Telefone fixo: pode não ter WhatsApp');
    return resultado('invalid', digits, 'Número não reconhecido');
}

function analisarCandidato(raw) {
    const digits = raw.replace(/\D/g, '').replace(/^0+/, '');
    if (!digits) return resultado('empty', '', 'Sem telefone cadastrado');

    if (digits.length === 8 || digits.length === 9) {
        return resultado('invalid', digits, 'Falta o DDD');
    }
    if (digits.length === 10 || digits.length === 11) {
        return analisarNacional(digits, digits);
    }
    if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) {
        return analisarNacional(digits.slice(2), digits);
    }
    if (digits.length >= 12 && digits.length <= 15) {
        return resultado('warning', digits, `DDI +${digits.slice(0, 2)} não é do Brasil`);
    }
    return resultado('invalid', digits, `${digits.length} dígitos: quantidade incorreta`);
}

/**
 * Analisa o telefone cadastrado (pode ter vários separados por ; , / |)
 * e escolhe o melhor.
 * status: ok | warning (pode enviar, mas confira) | invalid | empty.
 * `phone` é o número a enviar; fica vazio quando não dá para enviar.
 */
export function analyzePhone(value) {
    const candidatos = String(value || '')
        .split(/[;,/|]/)
        .map(analisarCandidato)
        .sort((a, b) => PRIORIDADE[a.status] - PRIORIDADE[b.status]);

    const melhor = candidatos[0] || resultado('empty', '', 'Sem telefone cadastrado');
    const enviavel = melhor.status === 'ok' || melhor.status === 'warning';

    return {
        phone: enviavel ? melhor.digits : '',
        status: melhor.status,
        issue: melhor.issue,
    };
}
