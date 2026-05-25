import React from "react";
import { BlockTitle, PrimaryParagraph } from "@/components/ui/typography";
import { PrimaryButton } from "@/components/ui";
import classes from "./editavatar.module.scss";

const EditAvatar = () => {
  return <div className={classes.editAvatar}>
    <BlockTitle>
        Редактирование аватара
    </BlockTitle>
    <PrimaryParagraph style={{marginBottom:30}}>
        Вы можете выбрать стиль аватара
    </PrimaryParagraph>
    <div className={classes.avatars}>
        <div className={classes.avatar}>

        </div>
        <div className={classes.avatar}>

        </div>
        <div className={classes.avatar}>

        </div>
        <div className={classes.avatar}>

        </div>
        <div className={classes.avatar}>

        </div>
        <div className={classes.avatar}>

        </div>
           <div className={classes.avatar}>

        </div>
           <div className={classes.avatar}>

        </div>
    </div>

    <PrimaryButton style={{maxWidth:380,margin:'0 auto'}} >
        Сохранить
    </PrimaryButton>

  </div>;
};

export default EditAvatar;
