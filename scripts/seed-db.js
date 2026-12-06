'use strict';

const { ensureSchema, seedTopicsInDb, loadTopicsFromDb, closePool, isDbConfigured } = require('../db');

const DEV_TOPICS = {
  pruebas_rapidas: {
    label: 'Pruebas Rápidas',
    icon: 'bolt',
    builtIn: true,
    questions: [
      {
        id: 'dev-1',
        question: '[DEV] ¿Cuánto es 2 + 2?',
        options: ['3', '4', '5', '22'],
        correct: 1,
        difficulty: 'facil',
        explanation: 'Pregunta de prueba fácil para verificar aciertos y puntuación.'
      },
      {
        id: 'dev-2',
        question: '[DEV] ¿Cuál es el color del Equipo Amarillo?',
        options: ['Rojo', 'Verde', 'Amarillo', 'Azul'],
        correct: 2,
        difficulty: 'facil',
        explanation: 'El Equipo A es el Equipo Amarillo.'
      },
      {
        id: 'dev-3',
        question: '[DEV] ¿Qué comodín descarta dos opciones incorrectas?',
        options: ['x2', '50/50', 'Salto', 'Escudo'],
        correct: 1,
        difficulty: 'facil',
        explanation: 'El comodín 50/50 elimina dos respuestas erróneas solo para tu equipo.'
      },
      {
        id: 'dev-4',
        question: '[DEV] ¿Cuántos puntos base da una respuesta correcta sin bonus?',
        options: ['50', '100', '150', '200'],
        correct: 1,
        difficulty: 'media',
        explanation: 'Cada acierto suma 100 pts base más bonus de velocidad y racha.'
      },
      {
        id: 'dev-5',
        question: '[DEV] ¿A partir de cuántos aciertos seguidos se activa el bonus de racha (+25)?',
        options: ['2', '3', '4', '5'],
        correct: 1,
        difficulty: 'dificil',
        explanation: 'El bonus de racha de +25 puntos se suma a partir de 3 aciertos consecutivos.'
      }
    ]
  },
  dev_futbol: {
    label: 'Fútbol (Dev)',
    icon: 'ball',
    builtIn: true,
    questions: [
      {
        id: 'dev-fut-1',
        question: '[DEV] ¿Cuántos jugadores por equipo inician un partido de fútbol 11?',
        options: ['9', '10', '11', '12'],
        correct: 2,
        difficulty: 'facil',
        explanation: 'Cada equipo sale al campo con 11 jugadores, incluido el portero.'
      },
      {
        id: 'dev-fut-2',
        question: '[DEV] ¿Cuántos minutos dura una parte reglamentaria en fútbol?',
        options: ['30', '40', '45', '50'],
        correct: 2,
        difficulty: 'facil',
        explanation: 'Un partido consta de dos partes de 45 minutos cada una.'
      },
      {
        id: 'dev-fut-3',
        question: '[DEV] ¿Qué tarjeta supone la expulsión inmediata de un jugador?',
        options: ['Amarilla', 'Roja', 'Azul', 'Verde'],
        correct: 1,
        difficulty: 'facil',
        explanation: 'La tarjeta roja directa (o doble amarilla) expulsa al jugador.'
      },
      {
        id: 'dev-fut-4',
        question: '[DEV] ¿Quién ganó el Mundial de Qatar 2022?',
        options: ['Francia', 'Argentina', 'Brasil', 'España'],
        correct: 1,
        difficulty: 'media',
        explanation: 'Argentina se impuso a Francia en la tanda de penaltis.'
      },
      {
        id: 'dev-fut-5',
        question: '[DEV] ¿Cuál es la distancia reglamentaria del punto de penalti a la portería?',
        options: ['9 metros', '11 metros', '13 metros', '16 metros'],
        correct: 1,
        difficulty: 'dificil',
        explanation: 'El punto de penalti está a 11 metros de la línea de gol.'
      }
    ]
  },
  dev_cultura: {
    label: 'Cultura (Dev)',
    icon: 'globe',
    builtIn: true,
    questions: [
      {
        id: 'dev-cg-1',
        question: '[DEV] ¿Cuál es la capital de España?',
        options: ['Barcelona', 'Madrid', 'Sevilla', 'Valencia'],
        correct: 1,
        difficulty: 'facil',
        explanation: 'Madrid es la capital de España desde el siglo XVI.'
      },
      {
        id: 'dev-cg-2',
        question: '[DEV] ¿Cuál es el planeta más cercano al Sol?',
        options: ['Venus', 'Mercurio', 'Marte', 'Tierra'],
        correct: 1,
        difficulty: 'facil',
        explanation: 'Mercurio es el primer planeta del sistema solar.'
      },
      {
        id: 'dev-cg-3',
        question: '[DEV] ¿Qué elemento químico tiene el símbolo H?',
        options: ['Helio', 'Hierro', 'Hidrógeno', 'Mercurio'],
        correct: 2,
        difficulty: 'facil',
        explanation: 'H es el símbolo del hidrógeno.'
      },
      {
        id: 'dev-cg-4',
        question: '[DEV] ¿En qué continente está Burkina Faso?',
        options: ['Asia', 'África', 'América', 'Oceanía'],
        correct: 1,
        difficulty: 'media',
        explanation: 'Burkina Faso es un país de África Occidental.'
      },
      {
        id: 'dev-cg-5',
        question: '[DEV] ¿Cuál es la capital de Burkina Faso?',
        options: ['Bamako', 'Uagadugú', 'Acra', 'Niamey'],
        correct: 1,
        difficulty: 'dificil',
        explanation: 'Uagadugú es la capital y mayor ciudad de Burkina Faso.'
      }
    ]
  }
};

async function main() {
  if (!isDbConfigured()) {
    console.error('Falta la variable de entorno DATABASE_URL.');
    process.exit(1);
  }

  const reset = process.argv.includes('--reset');

  await ensureSchema();
  await seedTopicsInDb(DEV_TOPICS, { reset });

  const topics = await loadTopicsFromDb();
  const totalQuestions = topics.reduce((sum, t) => sum + t.questions.length, 0);
  console.log(`[seed:dev] OK — ${topics.length} temas, ${totalQuestions} preguntas cargadas en PostgreSQL.`);
  await closePool();
}

main().catch((err) => {
  console.error('Error sembrando la base de datos:', err.message);
  process.exit(1);
});
