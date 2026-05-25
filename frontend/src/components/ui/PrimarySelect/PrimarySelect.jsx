import React from "react";
import classes from "./primarySelect.module.scss";

const PrimarySelect = ({ value, onChange, options , ...rest }) => {
  return (
    <div className={classes.primarySelect}>
    <select
    //   className={classes.}
      value={value}
      onChange={onChange}
      {...rest}
    >
      {options.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
    </div>
  );
};

export default PrimarySelect;
