import Chart from 'chart.js/auto';
import { formatBRL } from './format.js';

Chart.defaults.font.family = "'Roboto', system-ui, -apple-system, sans-serif";

const activeCharts = [];

const LIGHT_PALETTE = [
  '#006A5E',
  '#456179',
  '#4A635E',
  '#1B7F37',
  '#E69500',
  '#7B5800',
  '#005046',
  '#BA1A1A',
  '#6F7976',
  '#2E7D32'
];

const DARK_PALETTE = [
  '#82D5C7',
  '#ADC9E6',
  '#B1CCC5',
  '#81C784',
  '#FFB74D',
  '#E6C449',
  '#4FB6A8',
  '#FFB4AB',
  '#89938F',
  '#A5D6A7'
];

export function getThemeColors() {
  const isDark = Boolean(globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches);
  return {
    isDark,
    text: isDark ? '#BEC9C5' : '#3F4946',
    grid: isDark ? 'rgba(190, 201, 197, 0.16)' : 'rgba(63, 73, 70, 0.12)',
    border: isDark ? '#171D1B' : '#FFFFFF',
    primary: isDark ? '#82D5C7' : '#006A5E',
    muted: isDark ? '#54615E' : '#BEC9C5',
    pos: isDark ? '#81C784' : '#1B7F37',
    neg: isDark ? '#FFB4AB' : '#BA1A1A',
    lineFill: isDark ? 'rgba(130, 213, 199, 0.16)' : 'rgba(0, 106, 94, 0.14)',
    palette: isDark ? DARK_PALETTE : LIGHT_PALETTE
  };
}

/**
 * Destrói todas as instâncias de gráficos ativas antes de re-renderizar a aba.
 */
export function destroyCharts() {
  while (activeCharts.length > 0) {
    const chart = activeCharts.pop();
    try {
      chart.destroy();
    } catch {
      // ignora erro de instância já destruída
    }
  }
}

function createChart(canvas, config) {
  if (!canvas) {
    return null;
  }
  const chart = new Chart(canvas.getContext('2d'), config);
  activeCharts.push(chart);
  return chart;
}

function brlTooltipCallback(horizontal = false) {
  return {
    callbacks: {
      label(ctx) {
        const val = typeof ctx.parsed === 'number'
          ? ctx.parsed
          : (horizontal ? (ctx.parsed?.x ?? ctx.raw ?? 0) : (ctx.parsed?.y ?? ctx.raw ?? 0));
        const prefix = ctx.dataset?.label ? `${ctx.dataset.label}: ` : `${ctx.label}: `;
        return `${prefix}${formatBRL(val)}`;
      }
    }
  };
}

export function renderDoughnutChart(canvas, { labels, values }) {
  const theme = getThemeColors();
  return createChart(canvas, {
    type: 'doughnut',
    data: {
      labels,
      datasets: [
        {
          data: values,
          backgroundColor: labels.map((_, i) => theme.palette[i % theme.palette.length]),
          borderWidth: 2,
          borderColor: theme.border
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'bottom',
          labels: { color: theme.text, boxWidth: 12, font: { size: 11 } }
        },
        tooltip: brlTooltipCallback(horizontal)
      }
    }
  });
}

export function renderGroupedBarChart(canvas, { labels, datasets, horizontal = false }) {
  const theme = getThemeColors();
  const valueScale = {
    beginAtZero: true,
    ticks: {
      color: theme.text,
      callback: (val) => formatBRL(Number(val))
    },
    grid: { color: theme.grid }
  };
  const categoryScale = {
    ticks: { color: theme.text },
    grid: { color: theme.grid }
  };
  return createChart(canvas, {
    type: 'bar',
    data: {
      labels,
      datasets: datasets.map((ds, i) => ({
        label: ds.label,
        data: ds.data,
        backgroundColor: ds.color || theme.palette[i % theme.palette.length],
        borderRadius: 6
      }))
    },
    options: {
      indexAxis: horizontal ? 'y' : 'x',
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom', labels: { color: theme.text } },
        tooltip: brlTooltipCallback(horizontal)
      },
      scales: horizontal
        ? { x: valueScale, y: categoryScale }
        : { x: categoryScale, y: valueScale }
    }
  });
}

export function renderLineChart(canvas, { labels, label, data }) {
  const theme = getThemeColors();
  return createChart(canvas, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label,
          data,
          borderColor: theme.primary,
          backgroundColor: theme.lineFill,
          fill: true,
          tension: 0.25,
          pointRadius: 4,
          pointBackgroundColor: theme.primary
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom', labels: { color: theme.text } },
        tooltip: brlTooltipCallback(horizontal)
      },
      scales: {
        x: {
          ticks: { color: theme.text },
          grid: { color: theme.grid }
        },
        y: {
          ticks: {
            color: theme.text,
            callback: (val) => formatBRL(Number(val))
          },
          grid: { color: theme.grid }
        }
      }
    }
  });
}
