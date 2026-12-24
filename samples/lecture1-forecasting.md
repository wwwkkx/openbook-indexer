# Lecture 1: Demand Forecasting

--- page 1 ---
## 1.1 Why Forecast
**Forecast**: an estimate of future demand used to plan inventory, staffing and capacity.
Forecast error is the gap between actual and predicted demand.
Moving Average methods smooth out random noise in the demand series.

--- page 2 ---
## 1.2 Moving Average
Simple moving average: SMA_t = (D_{t-1} + D_{t-2} + ... + D_{t-n}) / n
A longer window gives a smoother forecast but reacts slowly to a trend.
Weighted moving average gives recent periods larger weights.

--- page 3 ---
## 1.3 Exponential Smoothing
**Exponential smoothing** — a forecast that updates the previous forecast by a share of the last error.
F_{t+1} = α·D_t + (1 − α)·F_t
The smoothing constant α lies between 0 and 1.
A high α reacts quickly to changes in demand.

--- page 4 ---
## 1.4 Measuring Forecast Error
MAD is defined as the mean absolute deviation of forecast errors.
MAD = Σ|D_t − F_t| / n
MAPE = (100/n) · Σ |D_t − F_t| / D_t
Tracking signal refers to the running sum of forecast errors divided by MAD.
A tracking signal outside ±4 suggests the forecast is biased.
