import React, { useState, useMemo, useEffect } from 'react';
import styles from './primarytable.module.scss';
import DateDropdown from '../DateDropdown/DateDropdown';
import CustomDropdown from '../CustomDropdown/CustomDropdown';

const PrimaryTable = ({
  columns,
  rows,
  enableFilter = true,
  enablePagination = true,
  rowsPerPageOptions = [10, 15, 20, 25, 50],
  defaultRowsPerPage = 10,
  externalPagination = null,
  filterConfig = [],                 // конфиг фильтров
  defaultShowFilters = false,        // панель фильтров по умолчанию
  onFiltersChange,                   // колбэк при изменении фильтров
  // New props for highlighting
  rowKey = null,                     // field name to use as key (e.g., 'id')
  highlightedIds = null,             // Set of IDs to highlight
  extraControls = null,              // Additional content to render in right controls
}) => {
  const initialRowsPerPage = rowsPerPageOptions.includes(defaultRowsPerPage)
    ? defaultRowsPerPage
    : rowsPerPageOptions[0];
  const isExternalPagination = Boolean(externalPagination);
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(initialRowsPerPage);
  const [showFilters, setShowFilters] = useState(defaultShowFilters);

  // Стабильный ключ для отслеживания реальной смены схемы фильтров
  const filterConfigKey = useMemo(() => JSON.stringify(filterConfig), [filterConfig]);

  // Утилита: построение начального состояния фильтров по конфигу
  const buildInitialFilters = (cfg) => {
    const obj = {};
    for (const item of cfg) {
      if (typeof item === 'string') obj[item] = '';
      else if (item && typeof item === 'object') {
        const key = Object.keys(item)[0];
        obj[key] = '';
      }
    }
    return obj;
  };

  // Текущее состояние фильтров
  const [filters, setFilters] = useState(() => buildInitialFilters(filterConfig));

  // Сбрасываем фильтры ТОЛЬКО когда изменилась схема filterConfig (по "ключу")
  useEffect(() => {
    const next = buildInitialFilters(filterConfig);

    // Обновляем только если изменилась "форма" (набор ключей), чтобы избежать лишних ререндеров
    const prevKeys = Object.keys(filters);
    const nextKeys = Object.keys(next);
    const sameShape =
      prevKeys.length === nextKeys.length &&
      nextKeys.every((k) => prevKeys.includes(k));

    if (!sameShape) {
      setFilters(next);
      setCurrentPage(1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterConfigKey]);

  const toggleFilters = () => setShowFilters(prev => !prev);

  // Парсим конфиг в унифицированный вид: { key, type: 'text' | 'select', options? }
  const parsedFilterConfig = useMemo(() => {
    return filterConfig.map(item => {
      if (typeof item === 'string') {
        return { key: item, type: 'text' };
      }
      const key = Object.keys(item)[0];
      const options = Array.isArray(item[key]) ? item[key] : [];
      return { key, type: 'select', options };
    });
  }, [filterConfig]); // завязываем на конфиг фильтров
  const hasFilterControls = enableFilter && parsedFilterConfig.length > 0;

  // Метка для плейсхолдера/лейбла: ищем по columns.accessor
  const getFieldLabel = (key) => {
    const col = columns.find(c => c.accessor === key);
    return col?.header || key;
  };

  // Применяем фильтрацию
  const filteredRows = useMemo(() => {
    let data = rows || [];

    for (const { key, type } of parsedFilterConfig) {
      const value = (filters[key] ?? '').toString().trim();
      if (!value) continue;

      if (type === 'text') {
        const needle = value.toLowerCase();
        data = data.filter(row =>
          (row?.[key] !== undefined && row[key] !== null)
            ? String(row[key]).toLowerCase().includes(needle)
            : false
        );
      } else {
        // select — точное сравнение
        data = data.filter(row => {
          const v = row?.[key];
          if (v === undefined || v === null) return false;
          return String(v).toLowerCase() === String(value).toLowerCase();
        });
      }
    }

    return data;
  }, [rows, filters, parsedFilterConfig]);

  // Пробрасываем наружу изменения фильтров (если нужно)
  useEffect(() => {
    if (typeof onFiltersChange === 'function') {
      onFiltersChange(filters);
    }
  }, [filters, onFiltersChange]);

  const visiblePage = isExternalPagination ? externalPagination.currentPage || 1 : currentPage;
  const totalPages = isExternalPagination
    ? externalPagination.totalPages || 1
    : Math.ceil(filteredRows.length / rowsPerPage) || 1;
  const paginatedRows = enablePagination && !isExternalPagination
    ? filteredRows.slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage)
    : filteredRows;

  const handlePrev = () => {
    if (isExternalPagination) {
      externalPagination.onPageChange?.(Math.max(visiblePage - 1, 1));
      return;
    }

    setCurrentPage(prev => Math.max(prev - 1, 1));
  };

  const handleNext = () => {
    if (isExternalPagination) {
      externalPagination.onPageChange?.(visiblePage + 1);
      return;
    }

    setCurrentPage(prev => Math.min(prev + 1, totalPages));
  };

  const prevDisabled = isExternalPagination
    ? externalPagination.prevDisabled ?? visiblePage <= 1
    : currentPage === 1;
  const nextDisabled = isExternalPagination
    ? externalPagination.nextDisabled ?? visiblePage === totalPages
    : currentPage === totalPages;

  const handleRowsPerPageSelect = (label) => {
    const num = parseInt(label);
    if (!isNaN(num)) {
      setRowsPerPage(num);
      setCurrentPage(1);
    }
  };

  const handleResetFilters = () => {
    setFilters(buildInitialFilters(filterConfig));
    setCurrentPage(1);
  };

  const handleFilterChange = (key, value) => {
    setFilters(prev => ({ ...prev, [key]: value }));
    setCurrentPage(1);
  };

  return (
    <div>
      <div className={styles.controls}>
        {/* пример, если понадобится датадропдаун */}
        {/* {enableFilter && <DateDropdown onApplyTodayFilter={() => {}} />} */}

        <div className={styles.rightControls}>
          {hasFilterControls && (
            <button className={styles.showFiltersBtn} onClick={toggleFilters}>
              {showFilters ? 'Скрыть фильтры' : 'Фильтры'}
            </button>
          )}
          {enablePagination && !isExternalPagination && (
            <CustomDropdown
              options={rowsPerPageOptions.map(opt => `${opt} строк`)}
              selected={`${rowsPerPage} строк`}
              onSelect={handleRowsPerPageSelect}
            />
          )}
          {extraControls}
        </div>
      </div>

      {hasFilterControls && showFilters && (
        <div className={styles.filterPanel}>
          <div className={styles.filterLeft}>
            {/* Динамические контролы по конфигу */}
            {parsedFilterConfig.map(({ key, type, options }) => (
              <div className={styles.filterRow} key={key}>
                {type === 'text' ? (
                  <input
                    type="text"
                    placeholder={getFieldLabel(key)}
                    className={styles.filterInput}
                    value={filters[key] ?? ''}
                    onChange={e => handleFilterChange(key, e.target.value)}
                  />
                ) : (
                  <select
                    className={styles.filterInput}
                    value={filters[key] ?? ''}
                    onChange={e => handleFilterChange(key, e.target.value)}
                  >
                    <option value="">{`Все: ${getFieldLabel(key)}`}</option>
                    {options.map(opt => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                )}
              </div>
            ))}
          </div>

          <div className={styles.filterButtons}>
            <button className={styles.resetBtn} onClick={handleResetFilters}>Сбросить</button>
          </div>
        </div>
      )}

      <div className={styles.tableWrapper}>
        <table className={styles.table}>
          <thead>
            <tr>{columns.map((col, idx) => <th key={idx}>{col.header}</th>)}</tr>
          </thead>
          <tbody>
            {paginatedRows.map((row, rowIndex) => {
              const key = rowKey ? row[rowKey] : rowIndex;
              const isHighlighted = highlightedIds?.has(key);
              return (
                <tr 
                  key={key} 
                  className={isHighlighted ? styles.highlightedRow : ''}
                >
                  {columns.map((col, colIndex) => (
                    <td key={colIndex}>
                      {col.render ? col.render(row[col.accessor], row) : row[col.accessor]}
                    </td>
                  ))}
                </tr>
              );
            })}
            {paginatedRows.length === 0 && (
              <tr>
                <td colSpan={columns.length} style={{ textAlign: 'center', padding: 16 }}>
                  Ничего не найдено
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {enablePagination && (
        <div className={styles.paginationRow}>
          {isExternalPagination && externalPagination.totalCount !== undefined && (
            <div className={styles.totalCount}>Всего: {externalPagination.totalCount}</div>
          )}
          <div className={styles.paginationFixed}>
            <button onClick={handlePrev} disabled={prevDisabled}>Назад</button>
            <div className={styles.pageNumber}>{visiblePage} / {totalPages}</div>
            <button onClick={handleNext} disabled={nextDisabled}>Вперёд</button>
          </div>
        </div>
      )}
    </div>
  );
};

export default PrimaryTable;
