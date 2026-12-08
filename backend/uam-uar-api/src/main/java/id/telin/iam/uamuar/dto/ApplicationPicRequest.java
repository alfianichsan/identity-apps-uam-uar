package id.telin.iam.uamuar.dto;

import java.util.List;

public class ApplicationPicRequest {

    private Integer version;
    private String drafterUAM;
    private String drafterUAR;
    private String uamPeriodType;
    private String uarPeriodType;
    private List<StepInput> aoSteps;
    private List<StepInput> bpoSteps;

    public Integer getVersion() {
        return version;
    }

    public void setVersion(Integer version) {
        this.version = version;
    }

    public String getDrafterUAM() {
        return drafterUAM;
    }

    public void setDrafterUAM(String drafterUAM) {
        this.drafterUAM = drafterUAM;
    }

    public String getDrafterUAR() {
        return drafterUAR;
    }

    public void setDrafterUAR(String drafterUAR) {
        this.drafterUAR = drafterUAR;
    }

    public String getUamPeriodType() {
        return uamPeriodType;
    }

    public void setUamPeriodType(String uamPeriodType) {
        this.uamPeriodType = uamPeriodType;
    }

    public String getUarPeriodType() {
        return uarPeriodType;
    }

    public void setUarPeriodType(String uarPeriodType) {
        this.uarPeriodType = uarPeriodType;
    }

    public List<StepInput> getAoSteps() {
        return aoSteps;
    }

    public void setAoSteps(List<StepInput> aoSteps) {
        this.aoSteps = aoSteps;
    }

    public List<StepInput> getBpoSteps() {
        return bpoSteps;
    }

    public void setBpoSteps(List<StepInput> bpoSteps) {
        this.bpoSteps = bpoSteps;
    }

    public static class StepInput {
        private Integer stepOrder;
        private String userId;

        public Integer getStepOrder() {
            return stepOrder;
        }

        public void setStepOrder(Integer stepOrder) {
            this.stepOrder = stepOrder;
        }

        public String getUserId() {
            return userId;
        }

        public void setUserId(String userId) {
            this.userId = userId;
        }
    }
}
