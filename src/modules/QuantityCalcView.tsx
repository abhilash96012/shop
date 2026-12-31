import React, { useMemo, useState } from 'react';
import { Calculator, FileSpreadsheet, IndianRupee, ListOrdered, Package, RotateCcw } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { DateRange } from '../types/models';
import { exportSoldItemsExcel, SoldItemsBreakdown } from '../components/SoldItemsBreakdown';
import { exportToExcel } from '../utils/export';
import { formatINR, formatProductLabel, getDateRangeFromPreset, roundCurrency } from '../utils/format';
import { Button, DateFilterBar, InputField, SearchBar } from '../components/ui/Primitives';

type CalcMode = 'box' | 'price' | 'budget' | 'sold';

const num = (v: string) => {
  const n = parseFloat(v);
  return Number.isFinite(n) && n >= 0 ? n : 0;
};

export const QuantityCalcView: React.FC = () => {
  const { state, showToast } = useApp();
  const [mode, setMode] = useState<CalcMode>('box');
  const [selectedProdId, setSelectedProdId] = useState('');
  const [soldDateRange, setSoldDateRange] = useState<DateRange>(() => getDateRangeFromPreset('today'));
  const [soldSearch, setSoldSearch] = useState('');

  // Mode 1: Box / Carton -> Pieces & Profit (start completely blank)
  const [boxes, setBoxes] = useState('');
  const [pcsPerBox, setPcsPerBox] = useState('');
  const [loosePcs, setLoosePcs] = useState('');
  const [totalBoxCost, setTotalBoxCost] = useState('');
  const [sellPricePerPc, setSellPricePerPc] = useState('');

  // Mode 2: Qty * Rate -> Total & Change
  const [qty, setQty] = useState('');
  const [unitRate, setUnitRate] = useState('');
  const [discount, setDiscount] = useState('');
  const [cashGiven, setCashGiven] = useState('');

  // Mode 3: Budget (₹) -> How many pieces?
  const [budgetAmt, setBudgetAmt] = useState('');
  const [itemPrice, setItemPrice] = useState('');

  const selectedProduct = useMemo(
    () => state.products.find((p) => p.id === selectedProdId),
    [state.products, selectedProdId]
  );

  const handlePickProduct = (id: string) => {
    setSelectedProdId(id);
    const p = state.products.find((x) => x.id === id);
    if (!p) return;
    setUnitRate(String(p.sellingPrice));
    setItemPrice(String(p.sellingPrice));
    setSellPricePerPc(String(p.sellingPrice));
    const nextPpb = p.pcsPerBox && p.pcsPerBox > 0 ? p.pcsPerBox : num(pcsPerBox);
    if (p.pcsPerBox && p.pcsPerBox > 0) {
      setPcsPerBox(String(p.pcsPerBox));
    }
    const currentPieces = num(boxes) * nextPpb + num(loosePcs);
    if (currentPieces > 0) {
      setTotalBoxCost(String(roundCurrency(currentPieces * p.purchasePrice)));
    }
  };

  // Mode 1 calculations
  const totalPieces = Math.max(0, num(boxes) * num(pcsPerBox) + num(loosePcs));
  const boxCostVal = num(totalBoxCost);
  const sellVal = num(sellPricePerPc);
  const costPerPiece = totalPieces > 0 ? roundCurrency(boxCostVal / totalPieces) : 0;
  const totalSellValue = roundCurrency(totalPieces * sellVal);
  const profitPerPiece = totalPieces > 0 && sellVal > 0 ? roundCurrency(sellVal - costPerPiece) : 0;
  const totalProfit = sellVal > 0 ? roundCurrency(totalSellValue - boxCostVal) : 0;

  // Mode 2 calculations
  const qtyVal = num(qty);
  const rateVal = num(unitRate);
  const discVal = num(discount);
  const cashVal = num(cashGiven);
  const billSubtotal = roundCurrency(qtyVal * rateVal);
  const billFinal = roundCurrency(Math.max(0, billSubtotal - discVal));
  const changeToReturn = cashGiven !== '' ? roundCurrency(cashVal - billFinal) : 0;

  // Mode 3 calculations
  const budgetVal = num(budgetAmt);
  const itemPriceVal = num(itemPrice);
  const budgetQty = itemPriceVal > 0 ? Math.floor(budgetVal / itemPriceVal) : 0;
  const budgetUsed = roundCurrency(budgetQty * itemPriceVal);
  const budgetLeftover = roundCurrency(Math.max(0, budgetVal - budgetUsed));

  const resetAll = () => {
    setSelectedProdId('');
    setBoxes('');
    setPcsPerBox('');
    setLoosePcs('');
    setTotalBoxCost('');
    setSellPricePerPc('');
    setQty('');
    setUnitRate('');
    setDiscount('');
    setCashGiven('');
    setBudgetAmt('');
    setItemPrice('');
    setSoldSearch('');
  };

  const handleExportExcel = () => {
    if (mode === 'sold') {
      exportSoldItemsExcel(state.sales, state.products, soldDateRange, soldSearch);
      showToast('Excel downloaded!', 'success');
      return;
    }
    if (mode === 'box') {
      exportToExcel('Box to Pieces', 'qty_calc_box', [
        {
          Product: selectedProduct?.name || 'Manual Entry',
          Boxes: num(boxes),
          'Pcs per Box': num(pcsPerBox),
          'Loose Pcs': num(loosePcs),
          'Total Pieces': totalPieces,
          'Total Paid (₹)': boxCostVal,
          'Cost / Pc (₹)': costPerPiece,
          'Sell Price / Pc (₹)': sellVal,
          'Total Sale Value (₹)': totalSellValue,
          'Profit / Pc (₹)': profitPerPiece,
          'Total Profit (₹)': totalProfit,
        },
      ]);
    } else if (mode === 'price') {
      exportToExcel('Qty x Rate', 'qty_calc_bill', [
        {
          Product: selectedProduct?.name || 'Manual Entry',
          Quantity: qtyVal,
          'Price / Item (₹)': rateVal,
          'Subtotal (₹)': billSubtotal,
          'Discount (₹)': discVal,
          'Final Bill (₹)': billFinal,
          'Cash Given (₹)': cashVal,
          [changeToReturn >= 0 ? 'Return Change (₹)' : 'Short By (₹)']: Math.abs(changeToReturn),
        },
      ]);
    } else {
      exportToExcel('Budget to Qty', 'qty_calc_budget', [
        {
          Product: selectedProduct?.name || 'Manual Entry',
          'Customer Money (₹)': budgetVal,
          'Price / Item (₹)': itemPriceVal,
          'Give Pieces': budgetQty,
          'Total Cost (₹)': budgetUsed,
          'Leftover Change (₹)': budgetLeftover,
        },
      ]);
    }
    showToast('Excel downloaded!', 'success');
  };

  return (
    <div className="space-y-4 animate-fade-in-up">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">Quantity Calculator</h2>
          <p className="text-xs text-slate-500">Box to pieces, quick total & sold qty list</p>
        </div>
        <div className="flex items-center gap-1.5">
          <Button variant="outline" size="sm" onClick={handleExportExcel}>
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" /> Excel
          </Button>
          <Button variant="outline" size="sm" onClick={resetAll}>
            <RotateCcw className="w-3.5 h-3.5" /> Clear
          </Button>
        </div>
      </div>

      {/* Mode Tabs */}
      <div className="grid grid-cols-4 gap-1 bg-slate-200/70 p-1 rounded-2xl">
        {[
          { id: 'box', label: 'Box→Pcs', icon: Package },
          { id: 'price', label: 'Qty×Rate', icon: Calculator },
          { id: 'budget', label: '₹→Qty', icon: IndianRupee },
          { id: 'sold', label: 'Sold Qty', icon: ListOrdered },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setMode(t.id as CalcMode)}
              className={`py-2 px-1 rounded-xl text-[11px] font-bold flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 cursor-pointer transition-all whitespace-nowrap ${
                mode === t.id ? 'bg-white text-[#0F2A4A] shadow-sm' : 'text-slate-600'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {/* Optional Product Picker (hidden on Sold Qty tab) */}
      {mode !== 'sold' && state.products.length > 0 && (
        <div className="card-surface p-3">
          <label className="block text-[11px] font-bold text-slate-500 mb-1">
            Pick a product (optional)
          </label>
          <select
            value={selectedProdId}
            onChange={(e) => handlePickProduct(e.target.value)}
            className="w-full h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800"
          >
            <option value="">-- Enter manually --</option>
            {state.products.map((p) => (
              <option key={p.id} value={p.id}>
                {formatProductLabel(p.name, p.mrp)} (Buy {formatINR(p.purchasePrice, true)} • Sell {formatINR(p.sellingPrice)})
              </option>
            ))}
          </select>
          {selectedProduct && (
            <p className="text-[11px] text-emerald-700 font-semibold mt-1.5">
              {selectedProduct.name} • In stock: {selectedProduct.stockQty} {selectedProduct.unit}
            </p>
          )}
        </div>
      )}

      {/* MODE 1: BOX / DOZEN / CARTON -> PIECES & PROFIT */}
      {mode === 'box' && (
        <div className="space-y-3">
          <div className="card-surface p-4 space-y-3">
            <div className="grid grid-cols-3 gap-2.5">
              <InputField
                label="Boxes / Packs"
                type="number"
                min="0"
                placeholder="0"
                value={boxes}
                onChange={(e) => setBoxes(e.target.value)}
              />
              <InputField
                label="Pcs per Box"
                type="number"
                min="0"
                placeholder="0"
                value={pcsPerBox}
                onChange={(e) => setPcsPerBox(e.target.value)}
              />
              <InputField
                label="Loose Pcs"
                type="number"
                min="0"
                placeholder="0"
                value={loosePcs}
                onChange={(e) => setLoosePcs(e.target.value)}
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              <span className="text-[10.5px] font-semibold text-slate-400 self-center mr-1">Pack size:</span>
              {[6, 10, 12, 20, 24, 30, 50, 100].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setPcsPerBox(String(n))}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer ${
                    pcsPerBox === String(n) ? 'bg-[#0F2A4A] text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {n === 12 ? '12 (Dozen)' : n}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <InputField
                label="Total Paid (₹)"
                type="number"
                min="0"
                step="0.01"
                placeholder="0"
                value={totalBoxCost}
                onChange={(e) => setTotalBoxCost(e.target.value)}
              />
              <InputField
                label="Sell Price / Pc (₹)"
                type="number"
                min="0"
                step="0.01"
                placeholder="0"
                value={sellPricePerPc}
                onChange={(e) => setSellPricePerPc(e.target.value)}
              />
            </div>
          </div>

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
                placeholder="0"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
              />
              <InputField
                label="Price per Item (₹)"
                type="number"
                min="0"
                step="0.01"
                placeholder="0"
                value={unitRate}
                onChange={(e) => setUnitRate(e.target.value)}
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[-1, 1, 5, 10, 12, 24].map((step) => (
                <button
                  key={step}
                  type="button"
                  onClick={() => setQty(String(Math.max(0, num(qty) + step)))}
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
                placeholder="0"
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
              />
              <InputField
                label="Cash Given (₹)"
                type="number"
                min="0"
                placeholder="0"
                value={cashGiven}
                onChange={(e) => setCashGiven(e.target.value)}
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[50, 100, 200, 500, 1000, 2000].map((note) => (
                <button
                  key={note}
                  type="button"
                  onClick={() => setCashGiven(String(note))}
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
                  {qtyVal} × {formatINR(rateVal, true)}{discVal > 0 ? ` − ${formatINR(discVal)}` : ''}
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
                placeholder="0"
                value={budgetAmt}
                onChange={(e) => setBudgetAmt(e.target.value)}
              />
              <InputField
                label="Price per Item (₹)"
                type="number"
                min="0.01"
                step="0.01"
                placeholder="0"
                value={itemPrice}
                onChange={(e) => setItemPrice(e.target.value)}
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[50, 100, 200, 500, 1000].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setBudgetAmt(String(amt))}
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
      {/* MODE 4: SOLD QTY (today / week / month / year + to whom how many) */}
      {mode === 'sold' && (
        <div className="space-y-3">
          <DateFilterBar range={soldDateRange} onChange={setSoldDateRange} />
          <SearchBar
            value={soldSearch}
            onChange={setSoldSearch}
            placeholder="Search item, shop or area..."
          />
          <SoldItemsBreakdown
            sales={state.sales}
            products={state.products}
            dateRange={soldDateRange}
            search={soldSearch}
            showExcelExport={false}
          />
        </div>
      )}
    </div>
  );
};
