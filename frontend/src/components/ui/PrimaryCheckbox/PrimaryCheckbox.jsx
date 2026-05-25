import React from "react";
import classes from "./primaryCheckbox.module.scss";
import { useId } from "react";

const PrimaryCheckbox = ({ label, onChange, ...props }) => {
  const id = useId();
  return (
    <label htmlFor={id} className={classes.primaryCheckbox}>
      <input type="checkbox" onChange={onChange} id={id} {...props} />
      <span className={classes.checkmark}></span>
      {label}
    </label>
  );
};

export default PrimaryCheckbox;
