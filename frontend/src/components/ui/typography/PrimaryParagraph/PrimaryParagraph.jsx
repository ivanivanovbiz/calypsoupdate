import React from "react";
import classes from "./primaryParagraph.module.scss";

const PrimaryParagraph = ({ children, ...props }) => {
  return (
    <p {...props} className={classes.primaryParagraph}>
      {children}
    </p>
  );
};

export default PrimaryParagraph;
