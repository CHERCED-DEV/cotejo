# Medición sintética de Cotejo 0.3.0

Fecha: 2026-12-02. Máquina: Intel(R) Core(TM) i5-10300H CPU @ 2.50GHz, 8 hilos, 34.1 GB de RAM, Node v20.19.0, win32 10.0.26200.

## Precisión, recall y F1 de la capa C1

| Detector | Semilla 14 (P / R / F1) | Semilla 41 (P / R / F1) | Semilla 47 (P / R / F1) | Las tres (P / R / F1) | TP / FP / FN |
|---|---|---|---|---|---|
| id_duplicado | 1 / 1 / 1 | 1 / 1 / 1 | 1 / 1 / 1 | 1 / 1 / 1 | 27 / 0 / 0 |
| referencia_rota | 1 / 1 / 1 | 1 / 1 / 1 | 1 / 1 / 1 | 1 / 1 / 1 | 72 / 0 / 0 |
| duplicado_exacto | 1 / 1 / 1 | 1 / 1 / 1 | 1 / 1 / 1 | 1 / 1 / 1 | 90 / 0 / 0 |
| termino_vago | 1 / 1 / 1 | 1 / 1 / 1 | 1 / 1 / 1 | 1 / 1 / 1 | 174 / 0 / 0 |
| acronimo_sin_definir | 1 / 1 / 1 | 1 / 1 / 1 | 1 / 1 / 1 | 1 / 1 / 1 | 40 / 0 / 0 |
| glosario_sin_uso | 1 / 1 / 1 | 1 / 1 / 1 | 1 / 1 / 1 | 1 / 1 / 1 | 6 / 0 / 0 |
| contradiccion_numerica | 1 / 1 / 1 | 1 / 1 / 1 | 1 / 1 / 1 | 1 / 1 / 1 | 60 / 0 / 0 |
| polaridad_opuesta | 1 / 1 / 1 | 1 / 1 / 1 | 1 / 1 / 1 | 1 / 1 / 1 | 57 / 0 / 0 |
| casi_exacto_shingles | 0 / 0 / — | 0 / 0 / — | 0 / 0 / — | 0 / 0 / — | 0 / 4 / 119 |

## Costo de la capa C1

| Semilla | Líneas | Unidades | Frío | Caliente (mediana de 4) | CPU en frío | RSS pico del proceso | Hallazgos | Mismo hash en 5 corridas y en otro proceso |
|---|---|---|---|---|---|---|---|---|
| 14 | 9991 | 6660 | 2379.5 ms | 1707.5 ms | 2328 ms | 351.8 MB | 1153 | sí |
| 41 | 9996 | 6660 | 1968.3 ms | 1435.7 ms | 2063 ms | 378 MB | 1128 | sí |
| 47 | 10019 | 6689 | 2737 ms | 2136.9 ms | 2563 ms | 384.2 MB | 1119 | sí |

## Tokens para el agente

| Semilla | Spec completa | Resumen compacto | Proporción |
|---|---|---|---|
| 14 | 356781 | 5002 | 1.40 % |
| 41 | 357040 | 4808 | 1.35 % |
| 47 | 358046 | 4955 | 1.38 % |
