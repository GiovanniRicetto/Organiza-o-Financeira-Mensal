import { formatBRL, formatPct, parseISODateParts } from './format.js';
import { MESES } from './schema.js';
import { progressLevel } from './calc.js';

/**
 * Cria um elemento DOM de forma segura (sem innerHTML).
 */
export function h(tag, attrs = null, ...children) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [key, value] of Object.entries(attrs)) {
      if (value === null || value === undefined || value === false) continue;
      if (key === 'className') {
        el.className = value;
      } else if (key.startsWith('on') && typeof value === 'function') {
        el.addEventListener(key.slice(2).toLowerCase(), value);
      } else if (key === 'dataset' && typeof value === 'object') {
        for (const [dk, dv] of Object.entries(value)) {
          el.dataset[dk] = String(dv);
        }
      } else if (value === true) {
        el.setAttribute(key, '');
      } else {
        el.setAttribute(key, String(value));
      }
    }
  }
  const append = (child) => {
    if (child === null || child === undefined || child === false) return;
    if (Array.isArray(child)) {
      for (const c of child) append(c);
    } else if (child instanceof Node) {
      el.appendChild(child);
    } else {
      el.appendChild(document.createTextNode(String(child)));
    }
  };
  append(children);
  return el;
}

export function icon(name, attrs = null) {
  return h('md-icon', attrs, name);
}

const BUTTON_TAGS = {
  filled: 'md-filled-button',
  outlined: 'md-outlined-button',
  text: 'md-text-button',
  tonal: 'md-filled-tonal-button'
};

export function mdButton({ variant = 'filled', label, icon: iconName = null, onClick = null, type = 'button' }) {
  const tag = BUTTON_TAGS[variant] || 'md-filled-button';
  return h(
    tag,
    { type, onClick },
    iconName ? h('md-icon', { slot: 'icon' }, iconName) : null,
    label
  );
}

export function iconButton(iconName, ariaLabel, onClick) {
  return h(
    'md-icon-button',
    { type: 'button', 'aria-label': ariaLabel, title: ariaLabel, onClick },
    h('md-icon', null, iconName)
  );
}

const BADGE_CLASSES = {
  'Recebido': 'badge-ok',
  'Pago': 'badge-ok',
  'Em dia': 'badge-ok',
  'Completo': 'badge-ok',
  'Concluída': 'badge-ok',
  'Quitada': 'badge-neutral',
  'Futura': 'badge-neutral',
  'Inativa': 'badge-neutral',
  'Ativa': 'badge-info',
  'À Vista': 'badge-info',
  'Guardando': 'badge-info',
  'Em Andamento': 'badge-info',
  'Projetada': 'badge-info',
  'Já na fatura': 'badge-ok',
  'Já lançada': 'badge-ok',
  'Pendente': 'badge-warn',
  'Pausada': 'badge-warn',
  'Atrasado': 'badge-danger',
  'Atrasada': 'badge-danger',
  'Cancelar': 'badge-danger',
  'Não soma (Cartão)': 'badge-warn',
  'Cartão VR/VA': 'badge-ok',
  'VR ou VA': 'badge-ok',
  'Em Conta': 'badge-info',
  'Fixa': 'badge-info',
  'Ana': 'badge-info',
  'Giovanni': 'badge-ok',
  'Conjunto': 'badge-neutral'
};

export function badge(text) {
  const variant = BADGE_CLASSES[text] || 'badge-neutral';
  return h('span', { className: `badge ${variant}` }, text);
}

export function moneySpan(value, { colored = false } = {}) {
  let cls = '';
  if (colored && typeof value === 'number' && Number.isFinite(value)) {
    if (value < -0.0001) cls = 'neg';
    else if (value > 0.0001) cls = 'pos';
  }
  return h('span', { className: cls || null }, formatBRL(value));
}

export function progressBar(pct) {
  const level = progressLevel(pct);
  const clamped =
    pct === null || pct === undefined || !Number.isFinite(pct)
      ? 0
      : Math.max(0, Math.min(1, pct));

  const prog = h('md-linear-progress', { className: level });
  prog.value = clamped;

  return h(
    'div',
    { className: 'progress-cell' },
    prog,
    h('span', null, formatPct(pct, 1))
  );
}

/**
 * Renderiza uma tabela responsiva MD3 com suporte a linha de total e ações CRUD.
 */
export function dataTable({
  columns,
  rows,
  totalRow = null,
  extraFooterRows = [],
  emptyText = 'Nenhum registro encontrado para o filtro atual.',
  extraActions = [],
  onEdit = null,
  onDelete = null
}) {
  const hasActions = Boolean(onEdit || onDelete || extraActions.length > 0);

  const headerCells = columns.map((col) =>
    h('th', { className: col.align === 'num' ? 'num' : null }, col.label)
  );
  if (hasActions) {
    headerCells.push(h('th', null, 'Ações'));
  }

  const tbodyRows = [];
  if (rows.length === 0) {
    tbodyRows.push(
      h(
        'tr',
        { className: 'empty-row' },
        h('td', { colspan: columns.length + (hasActions ? 1 : 0) }, emptyText)
      )
    );
  } else {
    for (const row of rows) {
      const cells = columns.map((col) => {
        const content = col.render ? col.render(row) : row[col.key];
        return h('td', { className: col.align === 'num' ? 'num' : null }, content);
      });
      if (hasActions) {
        const actionBtns = [];
        for (const act of extraActions) {
          if (!act.isVisible || act.isVisible(row)) {
            const label = typeof act.label === 'function' ? act.label(row) : act.label;
            const iconName = typeof act.icon === 'function' ? act.icon(row) : act.icon;
            actionBtns.push(iconButton(iconName, label, () => act.onClick(row)));
          }
        }
        if (onEdit) {
          actionBtns.push(iconButton('edit', 'Editar', () => onEdit(row)));
        }
        if (onDelete) {
          actionBtns.push(iconButton('delete', 'Excluir', () => onDelete(row)));
        }
        cells.push(h('td', null, h('div', { className: 'row-actions' }, actionBtns)));
      }
      tbodyRows.push(h('tr', null, cells));
    }
  }

  const footerRows = [];
  for (const sub of extraFooterRows) {
    const cells = columns.map((col) => {
      const content = col.renderTotal ? col.renderTotal(sub) : (col.render ? col.render(sub) : sub[col.key]);
      return h('td', { className: col.align === 'num' ? 'num' : null }, content ?? '');
    });
    if (hasActions) cells.push(h('td', null, ''));
    footerRows.push(h('tr', { className: sub._rowClass || 'subtotal-row' }, cells));
  }

  if (totalRow) {
    const cells = columns.map((col) => {
      const content = col.renderTotal
        ? col.renderTotal(totalRow)
        : (col.render ? col.render(totalRow) : totalRow[col.key]);
      return h('td', { className: col.align === 'num' ? 'num' : null }, content ?? '');
    });
    if (hasActions) cells.push(h('td', null, ''));
    footerRows.push(h('tr', { className: 'total-row' }, cells));
  }

  return h(
    'div',
    { className: 'table-wrap' },
    h(
      'table',
      { className: 'data-table' },
      h('thead', null, h('tr', null, headerCells)),
      h('tbody', null, tbodyRows),
      footerRows.length > 0 ? h('tfoot', null, footerRows) : null
    )
  );
}

/**
 * Abre um formulário modal usando md-dialog e retorna Promise<object|null>.
 */
export function openForm({ title, fields, values = {}, initialHint = '', onFieldChange = null, validate = null }) {
  return new Promise((resolve) => {
    const openerEl = document.activeElement;
    const dialog = h('md-dialog', { className: 'md-form-dialog' });
    const hintEl = h('p', { className: 'form-hint', hidden: !initialHint }, initialHint);
    const errorEl = h('p', { className: 'form-error', hidden: true });
    const inputs = new Map();
    const pendingSelectValues = [];

    const setHint = (msg = '') => {
      hintEl.textContent = msg;
      hintEl.hidden = !msg;
    };

    let settled = false;
    let submittedResult = null;

    const finish = (val) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };

    const formFields = fields.map((field) => {
      const inputId = `field-${field.name}`;
      const rawVal = values[field.name] !== undefined ? values[field.name] : field.defaultValue;

      if (field.type === 'select' || field.type === 'monthSelect') {
        const options =
          field.type === 'monthSelect'
            ? MESES.map((m, idx) => ({ value: String(idx + 1), label: m }))
            : (field.options || []).map((opt) =>
                typeof opt === 'object' ? opt : { value: String(opt), label: String(opt) }
              );
        const initialVal = rawVal !== undefined && rawVal !== null ? String(rawVal) : (options[0]?.value ?? '');

        const selectEl = h(
          'md-outlined-select',
          {
            id: inputId,
            name: field.name,
            label: field.label,
            'menu-positioning': 'fixed',
            required: field.required !== false,
            disabled: Boolean(field.disabled)
          },
          options.map((opt) =>
            h(
              'md-select-option',
              { value: opt.value, selected: initialVal === String(opt.value) },
              h('div', { slot: 'headline' }, opt.label)
            )
          )
        );
        pendingSelectValues.push({ selectEl, initialVal });
        inputs.set(field.name, selectEl);

        if (onFieldChange) {
          selectEl.addEventListener('change', () => onFieldChange(field.name, selectEl.value, inputs, setHint));
        }
        return selectEl;
      }

      if (field.type === 'date' || field.type === 'month') {
        const nativeInput = h('input', {
          id: inputId,
          name: field.name,
          type: field.type,
          required: field.required !== false,
          disabled: Boolean(field.disabled),
          value: rawVal ? String(rawVal) : ''
        });
        inputs.set(field.name, nativeInput);

        if (onFieldChange) {
          nativeInput.addEventListener('change', () => onFieldChange(field.name, nativeInput.value, inputs, setHint));
        }

        return h(
          'div',
          { className: 'md3-native-field' },
          h('label', { for: inputId }, field.label),
          nativeInput
        );
      }

      const attrs = {
        id: inputId,
        name: field.name,
        label: field.label,
        required: field.required !== false,
        disabled: Boolean(field.disabled)
      };

      if (field.type === 'money') {
        attrs.type = 'number';
        attrs.step = '0.01';
        attrs.min = field.min !== undefined ? String(field.min) : '0';
        attrs['prefix-text'] = 'R$ ';
        if (rawVal !== undefined && rawVal !== null && rawVal !== '') {
          attrs.value = String(Number(rawVal).toFixed(2));
        }
      } else if (field.type === 'percent') {
        attrs.type = 'number';
        attrs.step = '0.01';
        attrs.min = field.min !== undefined ? String(field.min) : '0';
        attrs.max = field.max !== undefined ? String(field.max) : '100';
        attrs['suffix-text'] = '%';
        if (rawVal !== undefined && rawVal !== null && rawVal !== '') {
          attrs.value = String((Number(rawVal) * 100).toFixed(2));
        }
      } else if (field.type === 'int') {
        attrs.type = 'number';
        attrs.step = '1';
        if (field.min !== undefined) attrs.min = String(field.min);
        if (field.max !== undefined) attrs.max = String(field.max);
        if (rawVal !== undefined && rawVal !== null) attrs.value = String(rawVal);
      } else {
        attrs.type = 'text';
        attrs.maxlength = String(field.maxLength || 200);
        if (rawVal !== undefined && rawVal !== null) attrs.value = String(rawVal);
      }

      const tf = h('md-outlined-text-field', attrs);
      inputs.set(field.name, tf);

      tf.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          tf.closest('form')?.requestSubmit?.();
        }
      });

      if (onFieldChange) {
        tf.addEventListener('input', () => onFieldChange(field.name, tf.value, inputs, setHint));
        tf.addEventListener('change', () => onFieldChange(field.name, tf.value, inputs, setHint));
      }
      return tf;
    });

    const form = h(
      'form',
      {
        slot: 'content',
        className: 'dialog-form',
        method: 'dialog',
        novalidate: true,
        onSubmit: (e) => {
          e.preventDefault();
          errorEl.hidden = true;
          const out = {};

          const showValidationError = (msg, targetEl = null) => {
            errorEl.textContent = msg;
            errorEl.hidden = false;
            targetEl?.focus?.();
          };

          for (const field of fields) {
            const el = inputs.get(field.name);
            if (el.disabled) {
              continue;
            }
            const rawVal = el.value;
            const trimmedVal = typeof rawVal === 'string' ? rawVal.trim() : rawVal;

            if (field.required !== false && (trimmedVal === '' || trimmedVal === null || trimmedVal === undefined)) {
              showValidationError(`O campo "${field.label}" é obrigatório.`, el);
              return;
            }

            if (field.transient) {
              continue;
            }

            if (field.type === 'money') {
              const num = Number(rawVal);
              if (!Number.isFinite(num) || num < (field.min ?? 0)) {
                showValidationError(`Valor inválido em "${field.label}".`, el);
                return;
              }
              out[field.name] = Math.round(num * 100) / 100;
            } else if (field.type === 'percent') {
              const num = Number(rawVal);
              if (!Number.isFinite(num) || num < (field.min ?? 0) || num > (field.max ?? 100)) {
                showValidationError(`Percentual inválido em "${field.label}".`, el);
                return;
              }
              out[field.name] = num / 100;
            } else if (field.type === 'int' || field.type === 'monthSelect') {
              const num = Number(rawVal);
              if (!Number.isInteger(num)) {
                showValidationError(`Número inteiro inválido em "${field.label}".`, el);
                return;
              }
              if (field.min !== undefined && num < field.min) {
                showValidationError(`"${field.label}" deve ser no mínimo ${field.min}.`, el);
                return;
              }
              if (field.max !== undefined && num > field.max) {
                showValidationError(`"${field.label}" deve ser no máximo ${field.max}.`, el);
                return;
              }
              out[field.name] = num;
            } else if (field.type === 'date') {
              const str = String(rawVal ?? '').trim();
              if (str && !parseISODateParts(str)) {
                showValidationError(`Data inválida em "${field.label}".`, el);
                return;
              }
              out[field.name] = str;
            } else if (field.type === 'month') {
              const str = String(rawVal ?? '').trim();
              if (str && !/^\d{4}-(0[1-9]|1[0-2])$/.test(str)) {
                showValidationError(`Mês/Ano inválido em "${field.label}".`, el);
                return;
              }
              out[field.name] = str;
            } else {
              out[field.name] = String(rawVal ?? '').trim();
            }
          }

          if (validate) {
            const rawValues = {};
            for (const f of fields) {
              const el = inputs.get(f.name);
              if (!el.disabled) rawValues[f.name] = el.value;
            }
            const customError = validate(out, rawValues);
            if (customError) {
              showValidationError(customError);
              return;
            }
          }

          submittedResult = out;
          finish(submittedResult);
          dialog.close();
        }
      },
      ...formFields,
      hintEl,
      errorEl,
      h(
        'div',
        { className: 'dialog-actions' },
        mdButton({
          variant: 'text',
          label: 'Cancelar',
          type: 'button',
          onClick: () => dialog.close()
        }),
        mdButton({
          variant: 'filled',
          label: 'Salvar',
          icon: 'check',
          type: 'submit'
        })
      )
    );

    dialog.append(
      h('div', { slot: 'headline' }, title),
      form
    );

    dialog.addEventListener('closed', () => {
      finish(submittedResult);
      dialog.remove();
      openerEl?.focus?.();
    });

    document.body.appendChild(dialog);

    Promise.all(
      pendingSelectValues.map(async ({ selectEl, initialVal }) => {
        if (selectEl.updateComplete) {
          await selectEl.updateComplete;
        }
        selectEl.value = initialVal;
      })
    ).finally(() => {
      dialog.show();
      const firstInput = fields[0] ? inputs.get(fields[0].name) : null;
      requestAnimationFrame(() => firstInput?.focus?.());
    });
  });
}

/**
 * Abre um diálogo de confirmação modal MD3.
 */
export function confirmDialog(title, message, confirmLabel = 'Confirmar') {
  return new Promise((resolve) => {
    const openerEl = document.activeElement;
    const dialog = h('md-dialog', { className: 'md-form-dialog' });
    let settled = false;
    let confirmed = false;

    const finish = (val) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };

    dialog.append(
      h('div', { slot: 'headline' }, title),
      h('div', { slot: 'content' }, h('p', null, message)),
      h(
        'div',
        { slot: 'actions' },
        mdButton({
          variant: 'text',
          label: 'Cancelar',
          onClick: () => dialog.close()
        }),
        mdButton({
          variant: 'filled',
          label: confirmLabel,
          onClick: () => {
            confirmed = true;
            finish(true);
            dialog.close();
          }
        })
      )
    );

    dialog.addEventListener('closed', () => {
      finish(confirmed);
      dialog.remove();
      openerEl?.focus?.();
    });

    document.body.appendChild(dialog);
    dialog.show();
  });
}

/**
 * Abre um diálogo com múltiplas escolhas e retorna o `value` escolhido ou null ao cancelar.
 */
export function choiceDialog({ title, message, choices = [] }) {
  return new Promise((resolve) => {
    const openerEl = document.activeElement;
    const dialog = h('md-dialog', { className: 'md-form-dialog' });
    let settled = false;
    let selected = null;

    const finish = (val) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };

    dialog.append(
      h('div', { slot: 'headline' }, title),
      h('div', { slot: 'content' }, h('p', null, message)),
      h(
        'div',
        { slot: 'actions', className: 'choice-dialog-actions' },
        mdButton({
          variant: 'text',
          label: 'Cancelar',
          onClick: () => dialog.close()
        }),
        ...choices.map((ch) =>
          mdButton({
            variant: ch.variant || 'tonal',
            label: ch.label,
            icon: ch.icon || null,
            onClick: () => {
              selected = ch.value;
              finish(selected);
              dialog.close();
            }
          })
        )
      )
    );

    dialog.addEventListener('closed', () => {
      finish(selected);
      dialog.remove();
      openerEl?.focus?.();
    });

    document.body.appendChild(dialog);
    dialog.show();
  });
}

/**
 * Abre um diálogo de confirmação modal MD3 exigindo digitação exata de uma frase.
 */
export function confirmPhraseDialog({ title, message, phrase, confirmLabel = 'Confirmar' }) {
  return new Promise((resolve) => {
    const openerEl = document.activeElement;
    const dialog = h('md-dialog', { className: 'md-form-dialog' });
    const expected = String(phrase || '').trim().toLowerCase();
    let settled = false;
    let confirmed = false;

    const finish = (val) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };

    const inputEl = h('md-outlined-text-field', {
      label: `Digite "${phrase}"`,
      placeholder: phrase,
      autocomplete: 'off',
      required: true
    });

    const handleSubmit = () => {
      if (!matches()) return;
      confirmed = true;
      finish(true);
      dialog.close();
    };

    const confirmBtn = mdButton({
      variant: 'filled',
      label: confirmLabel,
      onClick: handleSubmit
    });
    confirmBtn.disabled = true;

    const matches = () => String(inputEl.value || '').trim().toLowerCase() === expected;

    inputEl.addEventListener('input', () => {
      confirmBtn.disabled = !matches();
    });

    const form = h(
      'form',
      {
        slot: 'content',
        className: 'dialog-form',
        onSubmit: (e) => {
          e.preventDefault();
          handleSubmit();
        }
      },
      h('p', null, message),
      h('p', null, 'Para confirmar, digite: ', h('strong', null, phrase)),
      inputEl
    );

    const actions = h(
      'div',
      { slot: 'actions' },
      mdButton({
        variant: 'text',
        label: 'Cancelar',
        onClick: () => dialog.close()
      }),
      confirmBtn
    );

    dialog.append(h('div', { slot: 'headline' }, title), form, actions);

    dialog.addEventListener('closed', () => {
      finish(confirmed);
      dialog.remove();
      openerEl?.focus?.();
    });

    document.body.appendChild(dialog);
    dialog.show();
    requestAnimationFrame(() => inputEl.focus?.());
  });
}

/**
 * Exibe uma notificação estilo Snackbar MD3 com suporte opcional a botão de ação (ex.: Desfazer).
 */
export function toast(message, typeOrOptions = 'info') {
  const region = document.getElementById('toast-region');
  if (!region) return;
  const opts = typeof typeOrOptions === 'string' ? { type: typeOrOptions } : (typeOrOptions || {});
  const type = opts.type || 'info';
  const duration = opts.duration || (opts.onAction ? 6000 : 3500);

  const actionBtn =
    opts.actionLabel && typeof opts.onAction === 'function'
      ? h(
          'button',
          {
            type: 'button',
            className: 'toast-action',
            onClick: () => {
              opts.onAction();
              el.remove();
            }
          },
          opts.actionLabel
        )
      : null;

  const el = h(
    'div',
    { className: type === 'error' ? 'toast error' : 'toast' },
    h('span', null, message),
    actionBtn
  );
  region.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, duration);
}

/**
 * Exibe toast de exclusão/alteração com botão Desfazer padronizado.
 */
export function toastUndo(message, onUndo, undoMessage = 'Ação desfeita.') {
  toast(message, {
    actionLabel: 'Desfazer',
    onAction: () => {
      onUndo();
      toast(undoMessage);
    }
  });
}
