import React from "react";
import classes from "./primaryInput.module.scss";
import { useId } from "react";

const PrimaryInput = ({ label, type, onChange, ...props }) => {
  const id = useId();

  return (
    <div className={classes.primaryInput}>
      <label htmlFor={id}>{label}</label>
      <input type={type} onChange={onChange} {...props} id={id} />
    </div>
  );
};

export default PrimaryInput;
