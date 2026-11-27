import test from 'node:test';
import assert from 'node:assert/strict';
import { balanceRegister, filterDailyTransactions } from '../src/lib/utils/report.js';

test('register carries the opening balance forward and applies dated movements in saved order', () => {
  const rows = [
    { id: 'credit', date: '2026-11-27', createdAt: '2026-11-27T10:00:00Z', cashInPaise: 50000, cashOutPaise: 0 },
    { id: 'prior', date: '2026-11-26', cashInPaise: 100000, cashOutPaise: 0 },
    { id: 'future', date: '2026-11-28', cashInPaise: 99999, cashOutPaise: 0 },
    { id: 'debit', date: '2026-11-27', createdAt: '2026-11-27T09:00:00Z', cashInPaise: 0, cashOutPaise: 120000 },
    { id: 'funded', date: '2026-11-27', createdAt: '2026-11-27T11:00:00Z', cashInPaise: 0, cashOutPaise: 0, fundedPaise: 10000 },
  ];
  const original=JSON.stringify(rows);
  const register=balanceRegister(rows,'2026-11-27');
  assert.equal(register.openingPaise,100000);
  assert.deepEqual(register.rows.map(row=>[row.id,row.movementPaise,row.balancePaise]),[
    ['debit',-120000,-20000],['credit',50000,30000],['funded',0,30000],
  ]);
  assert.equal(register.closingPaise,30000);
  assert.equal(JSON.stringify(rows),original);
});

test('filtering a register preserves the full running balance and empty days carry it forward', () => {
  const rows=[
    { id:'a',date:'2026-11-26',cashInPaise:10000,cashOutPaise:0,source:'sales',reference:'A' },
    { id:'b',date:'2026-11-27',cashInPaise:0,cashOutPaise:4000,source:'fleet',reference:'B' },
    { id:'c',date:'2026-11-27',cashInPaise:2000,cashOutPaise:0,source:'sales',reference:'C' },
  ];
  const register=balanceRegister(rows,'2026-11-27');
  const filtered=filterDailyTransactions(register.rows,{date:'2026-11-27',source:'sales'});
  assert.equal(filtered.length,1);assert.equal(filtered[0].balancePaise,8000);
  assert.deepEqual(balanceRegister(rows,'2026-11-28'),{rows:[],openingPaise:8000,closingPaise:8000});
  assert.deepEqual(balanceRegister(rows,'2026-11-25'),{rows:[],openingPaise:0,closingPaise:0});
  assert.deepEqual(balanceRegister(rows,'2026-02-30'),{rows:[],openingPaise:0,closingPaise:0});
});
