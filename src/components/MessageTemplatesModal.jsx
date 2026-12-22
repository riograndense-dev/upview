import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, LoaderCircle, PencilLine, RotateCcw, Save, X } from 'lucide-react';

import * as apiService from '../api/apiService';

const SECTIONS = [
    { key: 'notary', label: 'Cartório', hint: 'Faturas a caminho do cartório' },
    { key: 'overdue', label: 'Vencidas', hint: 'Faturas já vencidas' },
    { key: 'today', label: 'Vencem hoje', hint: 'Faturas com vencimento hoje' },
    { key: 'upcoming', label: 'A vencer', hint: 'Faturas dos próximos dias' },
];

const TABS = [{ key: 'geral', label: 'Geral' }, ...SECTIONS];

const GENERAL_FIELDS = [
    { key: 'empresa', label: 'Nome da empresa', max: 160, rows: 1, help: 'Usado no placeholder {empresa}.' },
    { key: 'saudacao', label: 'Saudação', max: 2000, rows: 3, help: 'Abertura da mensagem.' },
    { key: 'encerramentoPendente', label: 'Encerramento (faturas pendentes)', max: 2000, rows: 3, help: 'Usado quando há faturas vencidas ou em cartório.' },
    { key: 'encerramentoLembrete', label: 'Encerramento (lembrete)', max: 2000, rows: 3, help: 'Usado quando só há faturas de hoje ou a vencer.' },
    { key: 'agradecimento', label: 'Agradecimento', max: 2000, rows: 2, help: 'Última linha da mensagem.' },
];

const SECTION_FIELDS = [
    { key: 'titulo', label: 'Título', rows: 1 },
    { key: 'introducao', label: 'Introdução', rows: 3 },
    { key: 'rotuloTotal', label: 'Rótulo do total', rows: 1, nullable: true, nullLabel: 'Exibir total' },
    { key: 'rodape', label: 'Rodapé', rows: 2, nullable: true, nullLabel: 'Exibir rodapé' },
];

const PLACEHOLDERS = [
    { token: '{nome}', label: 'Nome do cliente' },
    { token: '{empresa}', label: 'Empresa' },
    { token: '{diasCartorio}', label: 'Dias p/ cartório' },
];

function fieldError(value, max, nullable) {
    if (value === null) return nullable ? '' : 'Campo obrigatório.';
    if (!String(value).trim()) return 'Não pode ficar vazio.';
    if (value.length > max) return `Máximo de ${max} caracteres.`;
    return '';
}

/** Monta o corpo do PATCH apenas com o que mudou em relação ao original. */
function buildChanges(original, draft) {
    const changes = {};
    GENERAL_FIELDS.forEach(({ key }) => {
        if (draft[key] !== original[key]) changes[key] = draft[key];
    });
    const secoes = {};
    SECTIONS.forEach(({ key: section }) => {
        const diff = {};
        SECTION_FIELDS.forEach(({ key }) => {
            if (draft.secoes[section][key] !== original.secoes[section][key]) diff[key] = draft.secoes[section][key];
        });
        if (Object.keys(diff).length) secoes[section] = diff;
    });
    if (Object.keys(secoes).length) changes.secoes = secoes;
    return changes;
}

function collectErrors(draft) {
    const errors = {};
    GENERAL_FIELDS.forEach(({ key, max }) => {
        const error = fieldError(draft[key], max, false);
        if (error) errors[key] = error;
    });
    SECTIONS.forEach(({ key: section }) => {
        SECTION_FIELDS.forEach(({ key, nullable }) => {
            const error = fieldError(draft.secoes[section][key], 2000, nullable);
            if (error) errors[`${section}.${key}`] = error;
        });
    });
    return errors;
}

function TemplateField({ id, label, help, value, rows, max, error, nullable, nullLabel, onChange, onFocus }) {
    const enabled = value !== null;
    const inputClass = `mt-2 block w-full rounded-xl border-2 bg-white px-3 py-2.5 text-sm text-slate-900 focus:outline-none disabled:bg-slate-100 disabled:text-slate-400 ${
        error ? 'border-rose-300 focus:border-rose-500' : 'border-slate-200 focus:border-slate-900'
    }`;

    return (
        <div>
            <div className="flex items-center justify-between gap-3">
                <label htmlFor={id} className="text-sm font-bold text-slate-700">{label}</label>
                {nullable && (
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-500">
                        <input
                            type="checkbox"
                            checked={enabled}
                            onChange={(event) => onChange(event.target.checked ? '' : null)}
                            className="size-4 rounded border-slate-300 accent-emerald-600"
                        />
                        {nullLabel}
                    </label>
                )}
            </div>
            {rows === 1 ? (
                <input
                    id={id}
                    type="text"
                    value={value ?? ''}
                    disabled={!enabled}
                    maxLength={max}
                    onChange={(event) => onChange(event.target.value)}
                    onFocus={onFocus}
                    className={inputClass}
                />
            ) : (
                <textarea
                    id={id}
                    rows={rows}
                    value={value ?? ''}
                    disabled={!enabled}
                    maxLength={max}
                    onChange={(event) => onChange(event.target.value)}
                    onFocus={onFocus}
                    className={`${inputClass} resize-y`}
                />
            )}
            <div className="mt-1 flex justify-between gap-3 text-xs">
                <span className={error ? 'font-semibold text-rose-600' : 'text-slate-400'}>
                    {error || (enabled ? help : 'Não será exibido na mensagem.')}
                </span>
                {enabled && <span className="shrink-0 text-slate-400">{(value ?? '').length}/{max}</span>}
            </div>
        </div>
    );
}

/** Montado só enquanto aberto: cada abertura começa com estado limpo. */
export default function MessageTemplatesModal({ onClose }) {
    const [original, setOriginal] = useState(null);
    const [draft, setDraft] = useState(null);
    const [tab, setTab] = useState('geral');
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [showErrors, setShowErrors] = useState(false);
    // Último campo focado, para inserir placeholders na posição do cursor.
    const focused = useRef(null);

    useEffect(() => {
        const controller = new AbortController();
        apiService
            .getWhatsAppTemplates({ signal: controller.signal })
            .then((data) => {
                setOriginal(data);
                setDraft(structuredClone(data));
            })
            .catch((err) => {
                if (err.name !== 'AbortError') setError(err.message || 'Não foi possível carregar as mensagens.');
            })
            .finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });
        return () => controller.abort();
    }, []);

    const changes = useMemo(() => (original && draft ? buildChanges(original, draft) : {}), [original, draft]);
    const errors = useMemo(() => (draft ? collectErrors(draft) : {}), [draft]);
    const dirty = Object.keys(changes).length > 0;
    const hasErrors = Object.keys(errors).length > 0;

    const tabHasError = (key) =>
        key === 'geral'
            ? GENERAL_FIELDS.some((field) => errors[field.key])
            : SECTION_FIELDS.some((field) => errors[`${key}.${field.key}`]);

    function requestClose() {
        if (saving) return;
        if (dirty && !window.confirm('Descartar as alterações não salvas?')) return;
        onClose();
    }

    useEffect(() => {
        const onKey = (event) => {
            if (event.key === 'Escape') requestClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    });

    function setGeneral(key, value) {
        setNotice('');
        setDraft((current) => ({ ...current, [key]: value }));
    }

    function setSection(section, key, value) {
        setNotice('');
        setDraft((current) => ({
            ...current,
            secoes: { ...current.secoes, [section]: { ...current.secoes[section], [key]: value } },
        }));
    }

    function insertPlaceholder(token) {
        const target = focused.current;
        if (!target) return;
        const element = document.getElementById(target.id);
        const value = (target.section ? draft.secoes[target.section][target.key] : draft[target.key]) ?? '';
        if (value === null || element?.disabled) return;
        const start = element?.selectionStart ?? value.length;
        const end = element?.selectionEnd ?? value.length;
        const next = value.slice(0, start) + token + value.slice(end);
        if (target.section) setSection(target.section, target.key, next);
        else setGeneral(target.key, next);
        requestAnimationFrame(() => {
            element?.focus();
            element?.setSelectionRange(start + token.length, start + token.length);
        });
    }

    async function save() {
        setShowErrors(true);
        if (!dirty || hasErrors || saving) return;
        setSaving(true);
        setError('');
        try {
            const data = await apiService.updateWhatsAppTemplates(changes);
            setOriginal(data);
            setDraft(structuredClone(data));
            setShowErrors(false);
            setNotice('Mensagens salvas. Os próximos envios já usarão os novos textos.');
        } catch (err) {
            setError(err.message || 'Não foi possível salvar as mensagens.');
        } finally {
            setSaving(false);
        }
    }

    async function restoreDefaults() {
        if (!window.confirm('Restaurar todos os textos padrão? As personalizações atuais serão perdidas.')) return;
        setSaving(true);
        setError('');
        try {
            const data = await apiService.resetWhatsAppTemplates();
            setOriginal(data);
            setDraft(structuredClone(data));
            setShowErrors(false);
            setNotice('Textos padrão restaurados.');
        } catch (err) {
            setError(err.message || 'Não foi possível restaurar os textos padrão.');
        } finally {
            setSaving(false);
        }
    }

    const activeSection = SECTIONS.find((section) => section.key === tab);

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200"
            onClick={requestClose}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="templates-title"
                className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl animate-in zoom-in-95 duration-200"
                onClick={(event) => event.stopPropagation()}
            >
                <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-gradient-to-br from-white via-emerald-50/70 to-sky-50 p-6">
                    <div className="flex items-center gap-3">
                        <span className="flex size-11 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700 ring-1 ring-emerald-200">
                            <PencilLine size={22} />
                        </span>
                        <div>
                            <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-700">WhatsApp</p>
                            <h2 id="templates-title" className="text-xl font-black tracking-tight text-slate-900">Mensagens de cobrança</h2>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={requestClose}
                        aria-label="Fechar"
                        className="inline-flex size-9 items-center justify-center rounded-xl text-slate-500 hover:bg-white hover:text-slate-900"
                    >
                        <X size={20} />
                    </button>
                </div>

                {loading || !draft ? (
                    <div className="flex flex-1 items-center justify-center gap-3 p-12 text-sm font-semibold text-slate-500">
                        {loading ? (
                            <><LoaderCircle size={20} className="animate-spin" /> Carregando mensagens…</>
                        ) : (
                            <span className="inline-flex items-center gap-2 text-rose-600"><AlertCircle size={18} /> {error}</span>
                        )}
                    </div>
                ) : (
                    <>
                        <div className="border-b border-slate-200 px-6 pt-4">
                            <div className="flex gap-1 overflow-x-auto" role="tablist">
                                {TABS.map((item) => (
                                    <button
                                        key={item.key}
                                        type="button"
                                        role="tab"
                                        aria-selected={tab === item.key}
                                        onClick={() => setTab(item.key)}
                                        className={`relative whitespace-nowrap rounded-t-xl px-4 py-2.5 text-sm font-bold transition-colors ${
                                            tab === item.key
                                                ? 'bg-emerald-600 text-white'
                                                : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                                        }`}
                                    >
                                        {item.label}
                                        {showErrors && tabHasError(item.key) && (
                                            <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-rose-500" aria-label="contém erros" />
                                        )}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 bg-slate-50 px-6 py-3 text-xs">
                            <span className="font-bold text-slate-500">Inserir no campo:</span>
                            {PLACEHOLDERS.map((item) => (
                                <button
                                    key={item.token}
                                    type="button"
                                    title={item.label}
                                    onMouseDown={(event) => event.preventDefault()}
                                    onClick={() => insertPlaceholder(item.token)}
                                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono font-semibold text-emerald-700 hover:border-emerald-300 hover:bg-emerald-50"
                                >
                                    {item.token}
                                </button>
                            ))}
                            <span className="ml-auto text-slate-400">
                                <b>*negrito*</b> · <i>_itálico_</i>
                            </span>
                        </div>

                        <div className="flex-1 space-y-5 overflow-y-auto p-6">
                            {tab === 'geral'
                                ? GENERAL_FIELDS.map((field) => (
                                      <TemplateField
                                          key={field.key}
                                          id={`tpl-${field.key}`}
                                          label={field.label}
                                          help={field.help}
                                          rows={field.rows}
                                          max={field.max}
                                          value={draft[field.key]}
                                          error={showErrors ? errors[field.key] : ''}
                                          onChange={(value) => setGeneral(field.key, value)}
                                          onFocus={() => { focused.current = { id: `tpl-${field.key}`, key: field.key }; }}
                                      />
                                  ))
                                : (
                                    <>
                                        <p className="text-sm text-slate-500">
                                            Bloco usado para <b className="text-slate-700">{activeSection.hint.toLowerCase()}</b>. A lista de faturas é inserida entre a introdução e o total.
                                        </p>
                                        {SECTION_FIELDS.map((field) => {
                                            const id = `tpl-${tab}-${field.key}`;
                                            return (
                                                <TemplateField
                                                    key={id}
                                                    id={id}
                                                    label={field.label}
                                                    rows={field.rows}
                                                    max={2000}
                                                    nullable={field.nullable}
                                                    nullLabel={field.nullLabel}
                                                    value={draft.secoes[tab][field.key]}
                                                    error={showErrors ? errors[`${tab}.${field.key}`] : ''}
                                                    onChange={(value) => setSection(tab, field.key, value)}
                                                    onFocus={() => { focused.current = { id, section: tab, key: field.key }; }}
                                                />
                                            );
                                        })}
                                    </>
                                )}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4">
                            <button
                                type="button"
                                onClick={restoreDefaults}
                                disabled={saving}
                                className="inline-flex items-center gap-2 rounded-xl border-2 border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                            >
                                <RotateCcw size={16} /> Restaurar padrão
                            </button>

                            <div className="flex flex-1 flex-wrap items-center justify-end gap-3">
                                {error && (
                                    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-rose-600">
                                        <AlertCircle size={16} /> {error}
                                    </span>
                                )}
                                {!error && notice && (
                                    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700">
                                        <CheckCircle2 size={16} /> {notice}
                                    </span>
                                )}
                                {!error && showErrors && hasErrors && (
                                    <span className="text-sm font-semibold text-rose-600">Corrija os campos destacados.</span>
                                )}
                                <button
                                    type="button"
                                    onClick={() => {
                                        setDraft(structuredClone(original));
                                        setShowErrors(false);
                                    }}
                                    disabled={!dirty || saving}
                                    className="rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-200 disabled:opacity-40"
                                >
                                    Desfazer
                                </button>
                                <button
                                    type="button"
                                    onClick={save}
                                    disabled={!dirty || saving}
                                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-emerald-600/20 hover:bg-emerald-700 disabled:opacity-40"
                                >
                                    {saving ? <LoaderCircle size={16} className="animate-spin" /> : <Save size={16} />}
                                    Salvar
                                </button>
                            </div>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}
