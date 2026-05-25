
import React from "react";
import classes from "./toggleswitch.module.scss";

const ToggleSwitch = ({ checked, onChange }) => {
  return (
    <label className={classes.switch}>
      <input type="checkbox" checked={checked} onChange={onChange} />
      <span className={classes.slider}></span>
    </label>
  );
};

export default ToggleSwitch;
