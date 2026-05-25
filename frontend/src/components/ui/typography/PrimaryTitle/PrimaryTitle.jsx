import React from "react";
import classes from "./primaryTitle.module.scss";
const PrimaryTitle = ({ children }) => {
  return <h1 className={classes.primaryTitle}>{children}</h1>;
};

export default PrimaryTitle;
