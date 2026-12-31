import React, { useMemo, useState } from 'react';
import { Calculator, IndianRupee, Package, RotateCcw } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatINR, roundCurrency } from '../utils/format';
import { Button, InputField } from '../components/ui/Primitives';

type CalcMode = 'box' | 'price' | 'budget';

export const QuantityCalcView: React.FC = () => {
  const { state } = useApp();
  const [mode, setMode] = useState<CalcMode>('box');
  const [selectedProdId, setSelectedProdId] = useState('');

  // Mode 1: Box / Carton -> Pieces & Profit
  const [boxes, setBoxes] = useState(2);
  const [pcsPerBox, setPcsPerBox] = useState(24);
  const [loosePcs, setLoosePcs] = useState(0);
  const [totalBoxCost, setTotalBoxCost] = useState(792);
  const [sellPricePerPc, setSellPricePerPc] = useState(20);

  // Mode 2: Qty * Rate -> Total & Change
  const [qty, setQty] = useState(12);
  const [unitRate, setUnitRate] = useState(10);
  const [discount, setDiscount] = useState(0);
  const [cashGiven, setCashGiven] = useState(200);

  // Mode 3: Budget (₹) -> How many pieces?
  const [budgetAmt, setBudgetAmt] = useState(200);
  const [itemPrice, setItemPrice] = useState(14);

  const selectedProduct = useMemo(
    () => state.products.find((p) => p.id === selectedProdId),
    [state.products, selectedProdId]
  );

  const handlePickProduct = (id: string) => {
    setSelectedProdId(id);
    const p = state.products.find((x) => x.id === id);
    if (!p) return;
    setUnitRate(p.sellingPrice);
    setItemPrice(p.sellingPrice);
    setSellPricePerPc(p.sellingPrice);
    setTotalBoxCost(roundCurrency(Math.max(1, boxes * pcsPerBox + loosePcs) * p.purchasePrice));
  };

  // Mode 1 calculations
  const totalPieces = Math.max(0, boxes * pcsPerBox + loosePcs);
  const costPerPiece = totalPieces > 0 ? roundCurrency(totalBoxCost / totalPieces) : 0;
  const totalSellValue = roundCurrency(totalPieces * sellPricePerPc);
  const profitPerPiece = roundCurrency(sellPricePerPc - costPerPiece);
  const totalProfit = roundCurrency(totalSellValue - totalBoxCost);

  // Mode 2 calculations
  const billSubtotal = roundCurrency(qty * unitRate);
  const billFinal = roundCurrency(Math.max(0, billSubtotal - discount));
  const changeToReturn = roundCurrency(cashGiven - billFinal);

  // Mode 3 calculations
  const budgetQty = itemPrice > 0 ? Math.floor(budgetAmt / itemPrice) : 0;
  const budgetUsed = roundCurrency(budgetQty * itemPrice);
  const budgetLeftover = roundCurrency(Math.max(0, budgetAmt - budgetUsed));

  const resetAll = () => {
    setSelectedProdId('');
    setBoxes(0);
    setLoosePcs(0);
    setTotalBoxCost(0);
    setQty(1);
    setDiscount(0);
    setCashGiven(0);
    setBudgetAmt(0);
  };

  return (
    <div className="space-y-4 animate-fade-in-up">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">Quantity Calculator</h2>
          <p className="text-xs text-slate-500">Box to pieces, quick bill total & change</p>
        </div>
        <Button variant="outline" size="sm" onClick={resetAll}>
          <RotateCcw className="w-3.5 h-3.5" /> Reset
        </Button>
      </div>

      {/* Mode Tabs */}
      <div className="grid grid-cols-3 gap-1.5 bg-slate-200/70 p-1 rounded-2xl">
        {[
          { id: 'box', label: 'Box → Pcs', icon: Package },
          { id: 'price', label: 'Qty × Rate', icon: Calculator },
          { id: 'budget', label: '₹ → Qty', icon: IndianRupee },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setMode(t.id as CalcMode)}
              className={`py-2.5 px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1 cursor-pointer transition-all ${
                mode === t.id ? 'bg-white text-[#0F2A4A] shadow-sm' : 'text-slate-600'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {/* Optional Product Picker */}
      <div className="card-surface p-3">
        <label className="block text-[11px] font-bold text-slate-500 mb-1">
          Pick a product (optional — auto-fills price)
        </label>
        <select
          value={selectedProdId}
          onChange={(e) => handlePickProduct(e.target.value)}
          className="w-full h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800"
        >
          <option value="">-- Enter numbers manually --</option>
          {state.products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} (Buy {formatINR(p.purchasePrice, true)} • Sell {formatINR(p.sellingPrice)} • Stock {p.stockQty})
            </option>
          ))}
        </select>
        {selectedProduct && (
          <p className="text-[11px] text-emerald-700 font-semibold mt-1.5">
            Selected: {selectedProduct.name} • In stock: {selectedProduct.stockQty} {selectedProduct.unit}
          </p>
        )}
      </div>

      {/* MODE 1: BOX / DOZEN / CARTON -> PIECES & PROFIT */}
      {mode === 'box' && (
        <div className="space-y-3">
          <div className="card-surface p-4 space-y-3">
            <div className="grid grid-cols-3 gap-2.5">
              <InputField
                label="Boxes / Packs"
                type="number"
                min="0"
                value={boxes}
                onChange={(e) => setBoxes(Math.max(0, Number(e.target.value)))}
              />
              <InputField
                label="Pcs per Box"
                type="number"
                min="1"
                value={pcsPerBox}
                onChange={(e) => setPcsPerBox(Math.max(1, Number(e.target.value)))}
              />
              <InputField
                label="Loose Pcs"
                type="number"
                min="0"
                value={loosePcs}
                onChange={(e) => setLoosePcs(Math.max(0, Number(e.target.value)))}
              />
            </div>

            {/* Quick pack size buttons */}
            <div className="flex flex-wrap gap-1.5">
              <span className="text-[10.5px] font-semibold text-slate-400 self-center mr-1">Pack size:</span>
              {[6, 10, 12, 20, 24, 30, 50, 100].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setPcsPerBox(n)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer ${
                    pcsPerBox === n ? 'bg-[#0F2A4A] text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {n === 12 ? '12 (Dozen)' : n}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <InputField
                label="Total Amount Paid (₹)"
                type="number"
                min="0"
                step="0.01"
                value={totalBoxCost}
                onChange={(e) => setTotalBoxCost(Math.max(0, Number(e.target.value)))}
              />
              <InputField
                label="Sell Price / Pc (₹)"
                type="number"
                min="0"
                step="0.01"
                value={sellPricePerPc}
                onChange={(e) => setSellPricePerPc(Math.max(0, Number(e.target.value)))}
              />
            </div>
          </div>

          {/* Result Card */}
          <div className="rounded-3xl bg-gradient-to-br from-[#0F2A4A] to-[#1E4D87] text-white p-5 space-y-3 shadow-md">
            <div className="flex items-end justify-between">
              <div>
                <div className="text-xs text-sky-200 font-semibold">Total Pieces</div>
                <div className="text-4xl font-extrabold tabular-nums">{totalPieces}</div>
              </div>
              <div className="text-right">
                <div className="text-xs text-sky-200 font-semibold">Cost per Piece</div>
                <div className="text-2xl font-extrabold tabular-nums text-amber-300">
                  {formatINR(costPerPiece, true)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-3 border-t border-white/15 text-xs">
              <div>
                <div className="text-sky-200/80 text-[10.5px]">Total Sale</div>
                <div className="font-extrabold tabular-nums">{formatINR(totalSellValue, true)}</div>
              </div>
              <div>
                <div className="text-sky-200/80 text-[10.5px]">Profit / Pc</div>
                <div className={`font-extrabold tabular-nums ${profitPerPiece >= 0 ? 'text-emerald-300' : 'text-red-300'}`}>
                  {formatINR(profitPerPiece, true)}
                </div>
              </div>
              <div>
                <div className="text-sky-200/80 text-[10.5px]">Total Profit</div>
                <div className={`font-extrabold tabular-nums ${totalProfit >= 0 ? 'text-emerald-300' : 'text-red-300'}`}>
                  {formatINR(totalProfit, true)}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODE 2: QTY * RATE -> TOTAL & CHANGE */}
      {mode === 'price' && (
        <div className="space-y-3">
          <div className="card-surface p-4 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <InputField
                label="Quantity"
                type="number"
                min="0"
                step="1"
                value={qty}
                onChange={(e) => setQty(Math.max(0, Number(e.target.value)))}
              />
              <InputField
                label="Price per Item (₹)"
                type="number"
                min="0"
                step="0.01"
                value={unitRate}
                onChange={(e) => setUnitRate(Math.max(0, Number(e.target.value)))}
              />
            </div>

            {/* Quick Qty Tap Buttons */}
            <div className="flex flex-wrap gap-1.5">
              {[-1, 1, 5, 10, 12, 24].map((step) => (
                <button
                  key={step}
                  type="button"
                  onClick={() => setQty((prev) => Math.max(0, prev + step))}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-extrabold text-[#0F2A4A] cursor-pointer"
                >
                  {step > 0 ? `+${step}` : step}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <InputField
                label="Discount (₹)"
                type="number"
                min="0"
                value={discount}
                onChange={(e) => setDiscount(Math.max(0, Number(e.target.value)))}
              />
              <InputField
                label="Cash Given (₹)"
                type="number"
                min="0"
                value={cashGiven}
                onChange={(e) => setCashGiven(Math.max(0, Number(e.target.value)))}
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[50, 100, 200, 500, 1000, 2000].map((note) => (
                <button
                  key={note}
                  type="button"
                  onClick={() => setCashGiven(note)}
                  className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-800 cursor-pointer"
                >
                  ₹{note}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-3xl bg-gradient-to-br from-[#0F2A4A] to-[#0E9F6E] text-white p-5 space-y-3 shadow-md">
            <div className="flex items-end justify-between">
              <div>
                <div className="text-xs text-white/80 font-semibold">Final Bill</div>
                <div className="text-4xl font-extrabold tabular-nums">{formatINR(billFinal, true)}</div>
                <div className="text-[11px] text-white/80 mt-0.5">
                  {qty} × {formatINR(unitRate, true)}{discount > 0 ? ` − ${formatINR(discount)}` : ''}
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs text-white/80 font-semibold">
                  {changeToReturn >= 0 ? 'Return Change' : 'Short By'}
                </div>
                <div className={`text-2xl font-extrabold tabular-nums ${changeToReturn >= 0 ? 'text-amber-300' : 'text-red-300'}`}>
                  {formatINR(Math.abs(changeToReturn), true)}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODE 3: BUDGET (₹) -> HOW MANY PIECES */}
      {mode === 'budget' && (
        <div className="space-y-3">
          <div className="card-surface p-4 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <InputField
                label="Customer Money (₹)"
                type="number"
                min="0"
                value={budgetAmt}
                onChange={(e) => setBudgetAmt(Math.max(0, Number(e.target.value)))}
              />
              <InputField
                label="Price per Item (₹)"
                type="number"
                min="0.01"
                step="0.01"
                value={itemPrice}
                onChange={(e) => setItemPrice(Math.max(0, Number(e.target.value)))}
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[50, 100, 200, 500, 1000].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setBudgetAmt(amt)}
                  className="px-3 py-1 rounded-full bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  ₹{amt}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-3xl bg-gradient-to-br from-[#0F2A4A] to-[#1E4D87] text-white p-5 space-y-3 shadow-md">
            <div className="flex items-end justify-between">
              <div>
                <div className="text-xs text-sky-200 font-semibold">Give Pieces</div>
                <div className="text-4xl font-extrabold tabular-nums">{budgetQty}</div>
                <div className="text-[11px] text-sky-200/80 mt-0.5">
                  Cost: {formatINR(budgetUsed, true)}
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs text-sky-200 font-semibold">Leftover Change</div>
                <div className="text-2xl font-extrabold text-emerald-300 tabular-nums">
                  {formatINR(budgetLeftover, true)}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
