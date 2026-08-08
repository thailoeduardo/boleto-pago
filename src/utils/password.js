/**
 * Gera uma senha aleatória e segura com maiúsculas, minúsculas, números e caracteres especiais.
 * Exemplo de retorno: "G7h#kL9$mQ@2"
 * @param {number} length Comprimento da senha (padrão 12)
 * @returns {string} Senha segura gerada
 */
export function generateSecurePassword(length = 12) {
  const uppers = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lowers = 'abcdefghijkmnopqrstuvwxyz';
  const numbers = '23456789';
  const symbols = '!@#$%&*';

  const all = uppers + lowers + numbers + symbols;

  // Garante ao menos um caractere de cada grupo
  const required = [
    uppers[Math.floor(Math.random() * uppers.length)],
    lowers[Math.floor(Math.random() * lowers.length)],
    numbers[Math.floor(Math.random() * numbers.length)],
    symbols[Math.floor(Math.random() * symbols.length)],
  ];

  const remaining = [];
  for (let i = required.length; i < length; i++) {
    remaining.push(all[Math.floor(Math.random() * all.length)]);
  }

  // Embaralha a combinação final
  const result = [...required, ...remaining];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }

  return result.join('');
}
