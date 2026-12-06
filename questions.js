'use strict';

const futbol = require('./questions/futbol');
const culturaGeneral = require('./questions/cultura_general');
const politica = require('./questions/politica');

/**
 * Banco inicial de temas y preguntas de Burkina Quiz.
 * 80 preguntas por tema (240 en total).
 */
const DEFAULT_TOPICS = {
  futbol: {
    label: 'Fútbol',
    icon: 'ball',
    questions: futbol
  },
  cultura_general: {
    label: 'Cultura General',
    icon: 'globe',
    questions: culturaGeneral
  },
  politica: {
    label: 'Política',
    icon: 'columns',
    questions: politica
  }
};

module.exports = { DEFAULT_TOPICS };
