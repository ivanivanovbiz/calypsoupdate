import React from 'react'
import classes from './blockTitle.module.scss'
const BlockTitle = ({children, ...props}) => {
  return (
    <h2 className={classes.blockTitle} {...props}>
        {children}
    </h2>
  )
}

export default BlockTitle