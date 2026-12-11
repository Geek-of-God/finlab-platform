const assert = require('node:assert/strict');
const money = require('../src/utils/money');
const AppError = require('../src/utils/AppError');

describe('Helper monétaire money.js (decimal.js)', () => {
  it('évite le bug classique des flottants (0.1 + 0.2 = 0.30)', () => {
    const result = money.add('0.1', '0.2');
    assert.equal(money.formatMoney(result), '0.30');
    assert.equal(money.toDbString(result), '0.3000');
  });

  it('valide les montants positifs avec au plus 2 décimales', () => {
    assert.equal(money.toDbString(money.parsePositiveAmount('1500.50')), '1500.5000');
    assert.equal(money.toDbString(money.parsePositiveAmount(250)), '250.0000');
  });

  it('rejette 0, les montants négatifs, NaN et plus de 2 décimales', () => {
    const invalidInputs = [0, -10, '0', '-5.50', 'abc', null, undefined, '10.123'];

    for (const input of invalidInputs) {
      assert.throws(
        () => money.parsePositiveAmount(input),
        (err) => err instanceof AppError && err.code === 'INVALID_AMOUNT' && err.statusCode === 400
      );
    }
  });

  it('compare et soustrait avec exactitude', () => {
    assert.equal(money.isGreaterThanOrEqual('1000.0000', '1000.00'), true);
    assert.equal(money.isGreaterThanOrEqual('999.9900', '1000.00'), false);
    assert.equal(money.formatMoney(money.subtract('1000.50', '250.25')), '750.25');
  });
});